'use strict';
/* ============================================================
   LAYAR ANTRIAN TV — publik, tanpa login, tanpa data medis.
   Dibuka lewat  index.html?layar=ID  (profil diatur Admin).
   Pembaruan tiap 5 detik.

   SUARA PANGGILAN (dua mode, dipilih otomatis):
   1) "bicara"   : Web Speech (id-ID) — bila browser punya suara Indonesia.
   2) "rekaman"  : memutar klip audio di folder audio/ (huruf, angka, tujuan) berurutan.
                   Dipakai bila browser Smart TV tidak punya suara bicara.
   Paksa salah satu lewat alamat:  &suara=rekaman  atau  &suara=bicara
   Suara aktif dengan menekan tombol APA PUN pada remote / klik / sentuh (sekali).
   ============================================================ */
const TV = { id: '', data: null, lastKey: null, soundOn: false, fails: 0, sig: '', ctx: null, audio: null, seq: 0, mode: '', hasIdVoice: false };
const TV_ICON = { Loket: 'badge', Perawat: 'monitor_heart', Dokter: 'stethoscope', Lab: 'biotech', Kasir: 'payments', Farmasi: 'local_pharmacy' };
const ANGKA = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
const AUDIO_DIR = 'audio/';
const KLIP_AREA = { Loket: ['loket-pendaftaran'], Perawat: ['ruang-triase-perawat'], Lab: ['laboratorium'], Kasir: ['loket-kasir'], Farmasi: ['loket-farmasi'] };
const KLIP_POLI = ['umum', 'gigi', 'anak', 'kia'];

function startTV(id) {
  TV.id = id;
  document.body.classList.add('tv-mode');
  const root = $('#tv'); root.hidden = false;
  root.innerHTML =
    '<header class="tv-h"><div class="tv-brand"><i>' + ic('local_hospital') + '</i><div><h1 data-klinik>ERM Klinik</h1><small>Layanan rekam medis terpadu</small></div></div>' +
    '<div class="tv-chip"><span class="dot" data-dot></span><span data-status>Menghubungkan…</span></div>' +
    '<div class="tv-chip prof">' + ic('tv') + '<span data-prof>—</span></div>' +
    '<button class="tv-snd" data-snd>' + ic('volume_up') + '<span>Aktifkan Suara</span></button>' +
    '<div class="tv-clock"><b data-clock>--:--:--</b><small data-date></small></div></header>' +
    '<main class="tv-m"><section class="tv-call" data-call></section><section class="tv-grid" data-grid></section></main>' +
    '<footer class="tv-f"><span class="tag">' + ic('campaign') + 'PENGUMUMAN</span><div class="marq"><span data-ann></span></div></footer>';
  $('[data-snd]', root).addEventListener('click', toggleSuara);
  siapkanSuara();
  tick(); setInterval(tick, 1000);
  muatTV(); (function loop() { setTimeout(() => { muatTV().finally(loop); }, TV.fails > 5 ? 20000 : 5000); })();
}
function tick() {
  const d = new Date(), el = $('[data-clock]'); if (!el) return;
  el.textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  $('[data-date]').textContent = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}
async function muatTV() {
  const r = await apiGet({ action: 'tvData', layar: TV.id }, 15000);
  const dot = $('[data-dot]'), st = $('[data-status]');
  if (!r.success) {
    TV.fails++;
    if (dot) dot.className = 'dot off';
    if (st) st.textContent = TV.data ? 'Terputus — menampilkan data terakhir' : (r.message || 'Gagal memuat');
    if (!TV.data) $('[data-call]').innerHTML = '<div class="tv-empty">' + ic('cloud_off') + '<b>' + esc(r.message || 'Tidak dapat terhubung') + '</b><small>Periksa koneksi internet dan ID layar pada tautan.</small></div>';
    return;
  }
  TV.fails = 0; dot.className = 'dot'; st.textContent = 'Live Sync';
  const d = r.data, sig = JSON.stringify([d.panels, d.panggilan, d.pengumuman, d.klinik, d.layar]);
  if (sig === TV.sig) return;
  TV.sig = sig; TV.data = d; renderTV(d);
}
function renderTV(d) {
  $('[data-klinik]').textContent = d.klinik.toUpperCase();
  $('[data-prof]').textContent = d.layar.nama + (TV.id ? '  ?layar=' + TV.id : '');
  document.title = d.layar.nama + ' — ' + d.klinik;
  $('[data-ann]').textContent = d.pengumuman || 'Selamat datang. Mohon menunggu nomor antrian Anda dipanggil.';
  const snd = $('[data-snd]'); snd.disabled = !d.layar.suara;
  if (!d.layar.suara) { snd.querySelector('span').textContent = 'Suara mati (diatur admin)'; TV.soundOn = false; snd.classList.remove('on'); }
  const p = d.panggilan, call = $('[data-call]');
  if (p) {
    call.innerHTML = '<div class="tv-call-h"><i class="dot"></i>PANGGILAN SUARA BERLANGSUNG<span class="tv-ke">Panggilan ke-' + p.ke + '</span></div><div class="tv-lbl">NOMOR ANTRIAN</div><div class="tv-no pulse">' + esc(p.no) + '</div><div class="tv-hint">Silakan menuju ' + esc(p.tujuan) + '</div>' +
      '<div class="tv-dest">' + ic(TV_ICON[p.area] || 'place') + '<div><small>TUJUAN LAYANAN</small><b>' + esc(p.tujuan) + '</b>' + (p.sub ? '<span>' + esc(p.sub) + '</span>' : '') + '</div></div>';
  } else {
    call.innerHTML = '<div class="tv-empty">' + ic('hourglass_top') + '<b>Menunggu panggilan berikutnya</b><small>Nomor antrian yang dipanggil akan tampil di sini.</small></div>';
  }
  const key = p ? [p.no, p.area, p.ke, p.at].join('|') : '';
  if (TV.lastKey !== null && key && key !== TV.lastKey) ucapkan(p);
  TV.lastKey = key;
  const grid = $('[data-grid]'); grid.className = 'tv-grid n' + d.panels.length;
  grid.innerHTML = d.panels.map(panelHtml).join('');
}
function panelHtml(pn) {
  const sed = pn.sedang, ic0 = TV_ICON[pn.area];
  let main = '';
  if (pn.area === 'Dokter') {
    main = sed.length ? sed.map(s => '<div class="tv-row"><span><b>' + esc(s.tujuan) + '</b><small>' + esc(s.sub) + '</small></span><em>' + esc(s.no) + '</em></div>').join('') : '<div class="tv-idle">Belum ada panggilan</div>';
  } else {
    main = sed.length ? '<div class="tv-serve"><small>' + (pn.area === 'Farmasi' ? 'OBAT SIAP DIAMBIL' : 'SEDANG DILAYANI') + '</small><em>' + esc(sed[0].no) + '</em><span>' + esc(sed[0].tujuan) + (sed[0].sub && pn.area !== 'Farmasi' ? ' • ' + esc(sed[0].sub) : '') + '</span>' + (sed.length > 1 ? '<div class="tv-more">' + sed.slice(1).map(s => '<b>' + esc(s.no) + '</b>').join('') + '</div>' : '') + '</div>' : '<div class="tv-idle">Belum ada panggilan</div>';
    if (pn.proses.length) main += '<div class="tv-proc"><small>' + (pn.area === 'Farmasi' ? 'SEDANG DIRACIK' : 'SEDANG DIPROSES') + '</small>' + pn.proses.map(s => '<b>' + esc(s.no) + '</b>').join('') + '</div>';
  }
  return '<article class="tv-p a-' + pn.area + '"><header><i>' + ic(ic0) + '</i><div><h2>' + esc(pn.judul) + '</h2></div><span class="tv-cnt">' + pn.menunggu + ' menunggu</span></header><div class="tv-pm">' + main + '</div>' +
    '<footer><small>ANTRIAN SELANJUTNYA</small><div class="tv-nx">' + (pn.berikutnya.length ? pn.berikutnya.map(n => '<span class="' + (n.dilewati ? 'skip' : '') + '"><small>' + esc(n.poli || (n.dilewati ? 'dilewati' : '')) + '</small>' + esc(n.no) + '</span>').join('') : '<span class="none">Tidak ada</span>') + '</div></footer></article>';
}

/* ---------- SUARA ---------- */
function siapkanSuara() {
  // Daftar suara dimuat tidak serentak di sebagian browser
  if ('speechSynthesis' in window) {
    const cek = () => { try { TV.hasIdVoice = speechSynthesis.getVoices().some(v => /^id/i.test(v.lang)); } catch (e) { TV.hasIdVoice = false; } };
    cek();
    try { speechSynthesis.addEventListener('voiceschanged', cek); } catch (e) { speechSynthesis.onvoiceschanged = cek; }
  }
  // Tombol APA PUN pada remote / klik / sentuhan mengaktifkan suara (sekali).
  const buka = e => {
    if (TV.soundOn) return;
    const t = e && e.target;
    if (t && t.closest && t.closest('[data-snd]')) return;       // tombolnya sendiri ditangani handler klik
    const b = $('[data-snd]');
    if (b && !b.disabled) toggleSuara();
  };
  ['keydown', 'click', 'touchstart', 'pointerdown'].forEach(ev => addEventListener(ev, buka, true));
  const b = $('[data-snd]'); if (b) { try { b.focus(); } catch (e) {} }
}
function modeSuara() {
  const q = new URLSearchParams(location.search).get('suara');
  if (q === 'rekaman') return 'rekaman';
  if (q === 'bicara') return 'bicara';
  return ('speechSynthesis' in window && TV.hasIdVoice) ? 'bicara' : 'rekaman';
}
function labelSuara(teks) { const b = $('[data-snd]'); if (b) b.querySelector('span').textContent = teks; }
function toggleSuara() {
  const b = $('[data-snd]');
  if (!b || b.disabled) return;
  TV.soundOn = !TV.soundOn; b.classList.toggle('on', TV.soundOn);
  if (!TV.soundOn) {
    TV.seq++; labelSuara('Aktifkan Suara');
    if (TV.audio) { try { TV.audio.pause(); } catch (e) {} }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    return;
  }
  TV.mode = modeSuara();
  labelSuara(TV.mode === 'bicara' ? 'Suara Aktif (suara bicara)' : 'Suara Aktif (rekaman)');
  try { TV.ctx = TV.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (TV.ctx.state === 'suspended') TV.ctx.resume(); } catch (e) {}
  if (TV.mode === 'bicara') { chime(); setTimeout(() => bicara('Suara panggilan antrian aktif.'), 600); }
  else putarKlip(['ding', 'aktif']);        // juga "membuka kunci" elemen audio lewat interaksi pengguna
}

/** Nada ding-dong: WebAudio bila ada, jika tidak memakai klip. */
function chime() {
  try {
    const c = TV.ctx; if (!c) throw new Error('no ctx'); const t = c.currentTime;
    [[784, 0], [988, 0.25]].forEach(([f, d]) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.35, t + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.45); o.connect(g); g.connect(c.destination); o.start(t + d); o.stop(t + d + 0.5); });
  } catch (e) { putarKlip(['ding']); }
}
function bicara(teks) {
  if (!('speechSynthesis' in window)) { putarKlip(['ding']); return; }
  const u = new SpeechSynthesisUtterance(teks); u.lang = 'id-ID'; u.rate = 0.9;
  const v = speechSynthesis.getVoices().find(x => /^id/i.test(x.lang)); if (v) u.voice = v;
  speechSynthesis.cancel(); setTimeout(() => speechSynthesis.speak(u), 100);
}

/** Putar daftar klip berurutan memakai SATU elemen audio (lebih patuh pada kebijakan autoplay Smart TV). */
function putarKlip(nama) {
  const token = ++TV.seq;
  if (!TV.audio) { TV.audio = new Audio(); TV.audio.preload = 'auto'; }
  const a = TV.audio; let i = 0, guard = null;
  const lanjut = () => {
    clearTimeout(guard);
    if (token !== TV.seq || i >= nama.length) return;
    a.onended = lanjut; a.onerror = lanjut;
    a.src = AUDIO_DIR + nama[i++] + '.mp3';
    guard = setTimeout(lanjut, 6000);                       // klip macet -> lanjut ke berikutnya
    let p; try { p = a.play(); } catch (e) { p = null; }
    if (p && p.catch) p.catch(err => {
      clearTimeout(guard);
      if (err && err.name === 'NotAllowedError') {          // diblokir browser: minta interaksi lagi
        TV.soundOn = false; const b = $('[data-snd]'); if (b) b.classList.remove('on');
        labelSuara('Tekan tombol OK untuk aktifkan suara');
      } else lanjut();
    });
  };
  lanjut();
}
function klipPanggilan(p) {
  const parts = String(p.no).split('-'), huruf = (parts[0] || '').toLowerCase().split(''), angka = (parts[1] || '').split('');
  const n = ['ding', 'nomor-antrian'];
  huruf.forEach(h => { if (/^[a-z]$/.test(h)) n.push('l-' + h); });
  angka.forEach(d => { if (/^\d$/.test(d)) n.push('n' + d); });
  n.push('silakan-menuju');
  if (p.area === 'Dokter') {
    const t = String(p.tujuan || '').toLowerCase(), kata = KLIP_POLI.find(k => t.indexOf(k) > -1), ruang = (t.match(/ruang\s*(\d+)/) || [])[1];
    if (kata) { n.push('poli', kata); }
    if (ruang) { n.push('ruang'); ruang.split('').forEach(d => n.push('n' + d)); }
    if (!kata && !ruang) n.push('ruang-pemeriksaan');
  } else {
    (KLIP_AREA[p.area] || ['loket-pendaftaran']).forEach(k => n.push(k));
  }
  return n;
}
function ucapkan(p) {
  if (!TV.soundOn) return;
  if (TV.mode === 'bicara') {
    const parts = p.no.split('-'), angka = (parts[1] || '').split('').map(ch => ANGKA[+ch]).join(', ');
    chime();
    setTimeout(() => bicara('Nomor antrian ' + parts[0] + ', ' + angka + '. Silakan menuju ' + p.tujuan + '.'), 900);
  } else putarKlip(klipPanggilan(p));
}

/* ============================================================
   VERIFIKASI DOKUMEN — dibuka dari QR pada PDF (?verifikasi=KODE)
   ============================================================ */
async function showVerifikasi(kode) {
  document.body.classList.add('verif-mode');
  const root = $('#verif'); root.hidden = false;
  root.innerHTML = '<div class="verif-card"><div class="verif-logo">' + ic('verified_user') + '</div><h1>Verifikasi Dokumen</h1><p class="muted">Kode: <b class="mono">' + esc(kode) + '</b></p><div data-out>' + skeleton(2) + '</div></div>';
  const r = await apiGet({ action: 'verifyDoc', kode: kode }, 20000), out = $('[data-out]', root);
  if (!r.success) { out.innerHTML = '<div class="alert alert-err">' + ic('error') + '<div><b>Dokumen tidak terverifikasi</b><span>' + esc(r.message) + '</span></div></div>'; return; }
  const d = r.data;
  out.innerHTML = '<div class="alert alert-ok">' + ic('verified') + '<div><b>Dokumen ASLI — diterbitkan oleh ' + esc(d.klinik) + '</b><span>Status: ' + esc(d.status) + '</span></div></div><dl class="verif-dl"><dt>Jenis dokumen</dt><dd>' + esc(d.jenis) + '</dd><dt>Pasien</dt><dd>' + esc(d.pasien || '—') + '</dd><dt>Diterbitkan</dt><dd>' + esc(d.dibuat) + ' WIB</dd><dt>Keterangan</dt><dd>' + esc(d.ringkasan) + '</dd></dl><p class="muted">Nama pasien disamarkan untuk menjaga privasi. Bandingkan data di atas dengan dokumen fisik.</p>';
}
