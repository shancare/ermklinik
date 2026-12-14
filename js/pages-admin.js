'use strict';
/* ============================================================
   Halaman: Dashboard & Statistik · Layar TV · Master Data · Pengguna · Pengaturan
   ============================================================ */

const CHART_COLORS = ['#0D9488', '#4F46E5', '#06B6D4', '#F59E0B', '#E11D48', '#7C3AED'];
function niceMax(v) { if (v <= 5) return 5; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
function lineChart(host, labels, series) {
  const W = 720, H = 270, L = 36, R = 14, T = 14, B = 30, n = labels.length;
  const mx = niceMax(Math.max.apply(null, [1].concat(series.reduce((a, s) => a.concat(s.values), []))));
  const x = i => L + (n <= 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (H - T - B) * (1 - v / mx);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = mx * i / 4, yy = y(v); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" class="gl"/><text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end" class="gt">' + Math.round(v) + '</text>'; }
  const step = Math.max(1, Math.ceil(n / 8));
  labels.forEach((l, i) => { if (i % step === 0 || i === n - 1) g += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" class="gt">' + esc(l.slice(8) + '/' + l.slice(5, 7)) + '</text>'; });
  const paths = series.map((s, k) => {
    const c = CHART_COLORS[k % CHART_COLORS.length], pts = s.values.map((v, i) => x(i) + ',' + y(v));
    const line = n === 1 ? '' : '<path d="M' + pts.join(' L') + '" fill="none" stroke="' + c + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
    const area = k === 0 && n > 1 ? '<path d="M' + x(0) + ',' + y(0) + ' L' + pts.join(' L') + ' L' + x(n - 1) + ',' + y(0) + ' Z" fill="url(#ag)" opacity=".5"/>' : '';
    const dots = n <= 31 ? s.values.map((v, i) => '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="' + (n === 1 ? 5 : 3) + '" fill="' + c + '"/>').join('') : '';
    return area + line + dots;
  }).join('');
  host.innerHTML = '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik tren kunjungan harian per poli"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0D9488" stop-opacity=".35"/><stop offset="1" stop-color="#0D9488" stop-opacity="0"/></linearGradient></defs>' + g + paths + '<line class="guide" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" hidden/><rect class="hit" x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '" fill="transparent"/></svg><div class="tip" hidden></div></div>' +
    '<div class="legend">' + series.map((s, k) => '<span><i style="background:' + CHART_COLORS[k % CHART_COLORS.length] + '"></i>' + esc(s.nama) + '</span>').join('') + '</div>';
  const svg = $('svg', host), tip = $('.tip', host), guide = $('.guide', host), hit = $('.hit', host);
  hit.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    const i = Math.max(0, Math.min(n - 1, Math.round((px - L) / ((W - L - R) / Math.max(1, n - 1)))));
    guide.removeAttribute('hidden'); guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i));
    tip.hidden = false; tip.innerHTML = '<b>' + esc(fmtTgl(labels[i])) + '</b>' + series.map((s, k) => '<div><i style="background:' + CHART_COLORS[k % CHART_COLORS.length] + '"></i>' + esc(s.nama) + ': <b>' + s.values[i] + '</b></div>').join('');
    const left = Math.min(r.width - 150, Math.max(0, x(i) / W * r.width + 10)); tip.style.left = left + 'px'; tip.style.top = '10px';
  });
  hit.addEventListener('pointerleave', () => { tip.hidden = true; guide.setAttribute('hidden', ''); });
}
function muatSheetJS() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Pustaka Excel gagal dimuat. Periksa koneksi internet.')); document.head.appendChild(s); });
}
async function refreshBoot() {
  const r = await api('bootstrap'); if (r.success) { App.boot = r.data.boot; App.user = r.data.user; Store.set('session', { token: App.token, user: App.user, boot: App.boot }); }
}

/* ============================================================
   DASHBOARD
   ============================================================ */
registerPage('dashboard', {
  title: 'Dashboard & Statistik', icon: 'dashboard', roles: ['DOKTER', 'BIDAN'],
  template() {
    return '<div class="page-h"><div><span class="badge b-ok">' + ic('bolt') + 'Laporan hampir real-time</span><h1>Statistik & Analitik</h1><p>Ikhtisar kunjungan, mutu layanan, dan persediaan obat.</p></div>' +
      '<div class="acts"><div class="seg" data-range><button class="on" data-r="hari">Hari Ini</button><button data-r="7">7 Hari</button><button data-r="bulan">Bulan Ini</button><button data-r="kustom">Kustom</button></div>' +
      '<button class="btn btn-primary" data-export>' + ic('download') + 'Unduh Excel (.xlsx)</button></div></div>' +
      '<div class="custom-r" data-custom hidden><div class="field"><label>Dari</label><input type="date" name="from"></div><div class="field"><label>Sampai</label><input type="date" name="to"></div><button class="btn btn-ghost" data-apply>Terapkan</button></div>' +
      '<div class="kpis five" data-kpis>' + skeleton(4) + '</div>' +
      '<div class="grid-dash"><section class="card"><div class="card-h">' + ic('show_chart') + '<div><h2>Tren Kunjungan Harian per Poli</h2><p data-rl></p></div></div><div data-chart>' + skeleton(2) + '</div></section>' +
      '<section class="card"><div class="card-h">' + ic('leaderboard') + '<div><h2>10 Besar Diagnosis (ICD-10)</h2><p>Paling sering diinput dokter</p></div></div><div data-icd>' + skeleton(3) + '</div></section></div>' +
      '<section class="card" data-stokcard><div class="card-h">' + ic('inventory') + '<div><h2>Peringatan Stok Kritis & Kedaluwarsa</h2><p>Obat di bawah batas minimum atau mendekati ED</p></div></div><div class="table-wrap" data-stok></div></section>';
  },
  init(el) {
    el._st = { r: 'hari' };
    $('[data-range]', el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; el._st.r = b.dataset.r; $$('[data-range] button', el).forEach(x => x.classList.toggle('on', x === b)); $('[data-custom]', el).hidden = b.dataset.r !== 'kustom'; if (b.dataset.r !== 'kustom') this.load(el, true); });
    $('[data-apply]', el).addEventListener('click', () => this.load(el, true));
    $('[data-export]', el).addEventListener('click', e => this.ekspor(el, e.currentTarget));
    $('[name="from"]', el).value = $('[name="to"]', el).value = todayStr();
  },
  show(el) { this.load(el, false); Poll.set('dash', () => this.load(el, true, true), 300000, 600000); },
  payload(el) { const r = el._st.r; return r === 'kustom' ? { range: 'kustom', from: $('[name="from"]', el).value, to: $('[name="to"]', el).value } : { range: r }; },
  async load(el, force, silent) {
    const p = this.payload(el);
    await swr('dash:' + JSON.stringify(p), 'dashboard', p, d => this.render(el, d), { fresh: 60000, force, silent, onError: r => { $('[data-kpis]', el).innerHTML = retryBox(r.message); } });
  },
  render(el, d) {
    const k = d.kpi;
    $('[data-kpis]', el).innerHTML = kpiTile('Total Kunjungan', nf(k.kunjungan), nf(k.pasienUnik) + ' pasien unik', 'groups', 'teal') +
      kpiTile('Waktu Tunggu Rata-rata', k.tungguMenit + ' <small>menit</small>', k.tungguMenit === 0 ? 'Belum ada data' : (k.tungguMenit <= 20 ? 'Dalam target (≤ 20 mnt)' : 'Di atas target 20 mnt'), 'timer', k.tungguMenit > 20 ? 'rose' : 'cyan') +
      kpiTile('Lab Selesai Validasi', nf(k.lab), 'Pemeriksaan tervalidasi', 'science', 'indigo') + kpiTile('Resep Terlayani', nf(k.resep), 'Obat diserahkan', 'medication', 'green') +
      (k.pendapatan != null ? kpiTile('Pendapatan', rupiah(k.pendapatan), 'Pembayaran sah pada rentang ini', 'payments', 'amber') : '');
    $('[data-kpis]', el).classList.toggle('five', k.pendapatan != null);
    $('[data-rl]', el).textContent = fmtTgl(d.range.from) + (d.range.from === d.range.to ? '' : ' – ' + fmtTgl(d.range.to));
    const total = d.trend.series.reduce((a, s) => a + s.values.reduce((x, y) => x + y, 0), 0);
    if (!total) $('[data-chart]', el).innerHTML = emptyBox('show_chart', 'Belum ada kunjungan pada rentang ini'); else lineChart($('[data-chart]', el), d.trend.labels, d.trend.series);
    const mx = d.icd.length ? d.icd[0].jumlah : 1;
    $('[data-icd]', el).innerHTML = d.icd.length ? '<ol class="bars">' + d.icd.map((x, i) => '<li><div class="bar-h"><span>' + (i + 1) + '. ' + esc(x.nama) + ' <small>(' + esc(x.kode || '—') + ')</small></span><b>' + x.jumlah + ' <small>(' + x.persen + '%)</small></b></div><div class="bar"><i style="width:' + Math.max(4, x.jumlah / mx * 100) + '%;background:' + CHART_COLORS[i % 4] + '"></i></div></li>').join('') + '</ol>' : emptyBox('leaderboard', 'Belum ada diagnosis pada rentang ini');
    const sc = $('[data-stokcard]', el); sc.hidden = ['DOKTER', 'BIDAN'].indexOf(App.user.peran) > -1;
    $('[data-stok]', el).innerHTML = d.stokKritis.length ? '<table class="tbl"><thead><tr><th>Obat</th><th>Kategori</th><th>Batch</th><th class="r">Sisa</th><th class="r">Batas Min</th><th>ED</th><th>Status</th></tr></thead><tbody>' + d.stokKritis.map(o => '<tr><td><b>' + esc(o.nama) + '</b></td><td>' + badge(o.kategori || '—', 'info') + '</td><td class="mono">' + esc(o.batch || '—') + '</td><td class="r"><b class="txt-err">' + nf(o.stok) + '</b> ' + esc(o.satuan) + '</td><td class="r">' + nf(o.batasMin) + '</td><td>' + esc(o.exp ? fmtTgl(o.exp) : '—') + '</td><td>' + badge(o.status, o.status.indexOf('Kritis') === 0 ? 'err' : 'warn') + '</td></tr>').join('') + '</tbody></table>' : emptyBox('verified', 'Semua stok aman', 'Tidak ada obat di bawah batas minimum.');
  },
  async ekspor(el, btn) {
    if (App.user.peran !== 'ADMIN') return toast('Unduh Excel hanya untuk Admin.', 'warn');
    await busy(btn, async () => {
      const r = await api('laporan', this.payload(el));
      if (!r.success) return toast(r.message, 'err');
      try { await muatSheetJS(); } catch (e) { return toast(e.message, 'err'); }
      const wb = XLSX.utils.book_new();
      r.data.sheets.forEach(s => { const ws = XLSX.utils.aoa_to_sheet([s.headers].concat(s.rows)); ws['!cols'] = s.headers.map((h, i) => ({ wch: Math.min(40, Math.max(h.length + 2, ...s.rows.slice(0, 50).map(x => String(x[i] == null ? '' : x[i]).length + 2))) })); XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31)); });
      XLSX.writeFile(wb, 'Laporan_ERM_Klinik_' + r.data.range.from + '_sd_' + r.data.range.to + '.xlsx');
      toast('File Excel diunduh.');
    });
  }
});

/* ============================================================
   LAYAR ANTRIAN TV (pengaturan per TV)
   ============================================================ */
const AREA_OPT = [['Loket', 'Loket Pendaftaran'], ['Perawat', 'Triase & Perawat'], ['Dokter', 'Poli & Dokter/Bidan'], ['Lab', 'Laboratorium'], ['Kasir', 'Kasir / Pembayaran'], ['Farmasi', 'Farmasi & Apotek']];
function tvUrl(id) { return location.origin + location.pathname.replace(/index\.html$/, '') + '?layar=' + encodeURIComponent(id); }
registerPage('layar', {
  title: 'Layar Antrian TV', icon: 'tv', roles: [],
  template() {
    return '<div class="page-h"><div><h1>Layar Antrian TV</h1><p>Satu tampilan gabungan; pilih area yang tampil untuk setiap TV. Buka tautan profil di browser TV.</p></div><button class="btn btn-primary" data-add>' + ic('add') + 'Tambah Profil Layar</button></div><div class="cards3" data-list>' + skeleton(3) + '</div>' +
      '<section class="card"><div class="card-h">' + ic('info') + '<div><h2>Cara memasang di TV</h2></div></div><ol class="steps"><li>Buka tautan profil (tombol “Buka” atau “Salin tautan”) di browser TV / mini-PC.</li><li>Tekan tombol <b>Aktifkan Suara</b> sekali di layar agar panggilan bersuara (aturan browser).</li><li>Mode layar penuh: tekan <b>F11</b>. Layar memperbarui diri otomatis tiap beberapa detik.</li></ol></section>';
  },
  init(el) {
    $('[data-add]', el).addEventListener('click', () => this.form(el, null));
    $('[data-list]', el).addEventListener('click', e => {
      const b = e.target.closest('[data-do]'); if (!b) return; const l = (el._rows || []).find(x => x.id === b.dataset.id), act = b.dataset.do;
      if (act === 'edit') return this.form(el, l);
      if (act === 'buka') return window.open(tvUrl(l.id), '_blank', 'noopener');
      if (act === 'salin') return navigator.clipboard.writeText(tvUrl(l.id)).then(() => toast('Tautan disalin.'), () => modal({ title: 'Tautan layar', body: '<input readonly value="' + esc(tvUrl(l.id)) + '" onfocus="this.select()">' }));
      if (act === 'hapus') confirmDlg('Hapus profil “' + l.nama + '”? TV yang memakai tautan ini akan berhenti menampilkan antrian.', 'Hapus', true).then(async ok => { if (!ok) return; const r = await api('layarHapus', { id: l.id }); if (!r.success) return toast(r.message, 'err'); toast(r.message); this.load(el); });
    });
  },
  show(el) { this.load(el); },
  async load(el) {
    const r = await api('layarList');
    if (!r.success) { $('[data-list]', el).innerHTML = retryBox(r.message); return; }
    el._rows = r.data;
    $('[data-list]', el).innerHTML = r.data.length ? r.data.map(l => '<article class="card tvc"><div class="card-h">' + ic('tv') + '<div><h2>' + esc(l.nama) + '</h2><p class="mono">?layar=' + esc(l.id) + '</p></div>' + badge(l.aktif === 'Ya' ? 'Aktif' : 'Nonaktif', l.aktif === 'Ya' ? 'ok' : 'mut') + '</div>' +
      '<div class="chips">' + l.area.map(a => '<span class="chip">' + esc((AREA_OPT.find(x => x[0] === a) || [a, a])[1]) + '</span>').join('') + '</div>' +
      '<p class="muted">' + (l.poli ? 'Poli: ' + esc(nameOfPoli(l.poli)) + ' • ' : '') + l.berikutnya + ' antrian berikutnya • Suara ' + (l.suara === 'Ya' ? 'aktif' : 'mati') + '</p>' +
      '<div class="acts"><button class="btn btn-primary btn-sm" data-do="buka" data-id="' + esc(l.id) + '">' + ic('open_in_new') + 'Buka</button><button class="btn btn-ghost btn-sm" data-do="salin" data-id="' + esc(l.id) + '">' + ic('link') + 'Salin tautan</button><button class="icon-btn" data-do="edit" data-id="' + esc(l.id) + '" aria-label="Ubah">' + ic('edit') + '</button><button class="icon-btn" data-do="hapus" data-id="' + esc(l.id) + '" aria-label="Hapus">' + ic('delete') + '</button></div></article>').join('') : emptyBox('tv', 'Belum ada profil layar', 'Klik “Tambah Profil Layar”.');
  },
  form(el, l) {
    l = l || { id: '', nama: '', area: ['Loket', 'Perawat', 'Dokter', 'Lab', 'Farmasi'], poli: '', berikutnya: 3, suara: 'Ya', aktif: 'Ya' };
    modal({ title: l.id ? 'Ubah Profil Layar' : 'Profil Layar Baru', body:
      '<div class="field"><label>ID layar (dipakai di tautan) *</label><input name="id" value="' + esc(l.id) + '"' + (l.id ? ' readonly' : '') + ' placeholder="Contoh: TV2" maxlength="20"></div>' +
      '<div class="field"><label>Nama layar *</label><input name="nama" value="' + esc(l.nama) + '" placeholder="TV Ruang Tunggu Poli"></div>' +
      '<div class="field"><label>Area yang ditampilkan *</label><div class="checks">' + AREA_OPT.map(a => '<label class="chk"><input type="checkbox" name="area" value="' + a[0] + '"' + (l.area.indexOf(a[0]) > -1 ? ' checked' : '') + '> ' + a[1] + '</label>').join('') + '</div></div>' +
      '<div class="form-grid"><div class="field"><label>Filter poli (area Dokter)</label><select name="poli"><option value="">Semua poli</option>' + (App.boot.poli || []).map(p => '<option value="' + esc(p.kode) + '"' + (l.poli === p.kode ? ' selected' : '') + '>' + esc(p.nama) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Antrian berikutnya yang tampil</label><select name="berikutnya">' + [1, 2, 3, 4, 5, 6].map(n => '<option' + (Number(l.berikutnya) === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Suara panggilan</label><select name="suara"><option value="Ya"' + (l.suara === 'Ya' ? ' selected' : '') + '>Aktif</option><option value="Tidak"' + (l.suara === 'Tidak' ? ' selected' : '') + '>Mati</option></select></div>' +
      '<div class="field"><label>Status</label><select name="aktif"><option value="Ya"' + (l.aktif === 'Ya' ? ' selected' : '') + '>Aktif</option><option value="Tidak"' + (l.aktif === 'Tidak' ? ' selected' : '') + '>Nonaktif</option></select></div></div>',
      actions: [{ label: 'Batal' }, { label: 'Simpan', cls: 'btn-primary', icon: 'save', close: false, onClick: async m => {
        const g = n => $('[name="' + n + '"]', m).value, area = $$('[name="area"]:checked', m).map(x => x.value);
        const r = await api('layarSimpan', { id: g('id'), nama: g('nama'), area, poli: g('poli'), berikutnya: g('berikutnya'), suara: g('suara'), aktif: g('aktif') });
        if (!r.success) { toast(r.message, 'err'); return false; } toast(r.message); closeModal(); this.load(el); } }] });
  }
});

/* ============================================================
   MASTER DATA (Poli & Pemeriksaan Lab)
   ============================================================ */
registerPage('master', {
  title: 'Master Data', icon: 'database', roles: [],
  template() {
    return '<div class="page-h"><div><h1>Master Data</h1><p>Poli dan daftar pemeriksaan laboratorium beserta nilai rujukannya. Obat dikelola di menu Farmasi.</p></div><div class="seg" data-tabs><button class="on" data-t="poli">Poli</button><button data-t="lab">Pemeriksaan Lab</button><button data-t="tarif">Tarif & Tindakan</button></div></div>' +
      '<section class="card" data-pane="poli"><div class="card-h">' + ic('medical_services') + '<div><h2>Poli / Unit Layanan</h2><p>Awalan huruf menjadi awalan nomor antrian (mis. A-001)</p></div><button class="btn btn-primary" data-addpoli>' + ic('add') + 'Tambah Poli</button></div><div data-poli></div></section>' +
      '<section class="card" data-pane="lab" hidden><div class="card-h">' + ic('biotech') + '<div><h2>Pemeriksaan Laboratorium</h2><p>Nilai rujukan dipakai untuk penandaan Normal / Tinggi / Rendah otomatis</p></div><button class="btn btn-primary" data-addlab>' + ic('add') + 'Tambah Pemeriksaan</button></div><div data-lab>' + skeleton(2) + '</div></section>' +
      '<section class="card" data-pane="tarif" hidden><div class="card-h">' + ic('payments') + '<div><h2>Tarif & Tindakan</h2><p>Dasar perhitungan tagihan kasir. Harga obat diatur di Farmasi, harga paket lab di tab Pemeriksaan Lab.</p></div><button class="btn btn-primary" data-addtarif>' + ic('add') + 'Tambah Tarif</button></div><div class="alert alert-warn sm">' + ic('warning') + '<span>Harga bawaan hanyalah <b>contoh</b>. Sesuaikan dengan tarif klinik Anda sebelum dipakai.</span></div><div class="table-wrap" data-tarif>' + skeleton(2) + '</div></section>';
  },
  init(el) {
    $('[data-tabs]', el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('[data-tabs] button', el).forEach(x => x.classList.toggle('on', x === b)); $$('[data-pane]', el).forEach(p => { p.hidden = p.dataset.pane !== b.dataset.t; }); if (b.dataset.t === 'lab') this.loadLab(el); if (b.dataset.t === 'tarif') this.loadTarif(el); });
    $('[data-addpoli]', el).addEventListener('click', () => this.formPoli(el, null));
    $('[data-addlab]', el).addEventListener('click', () => this.formLab(el, null));
    $('[data-addtarif]', el).addEventListener('click', () => this.formTarif(el, null));
    $('[data-tarif]', el).addEventListener('click', e => {
      const b = e.target.closest('[data-edit]'); if (b) return this.formTarif(el, el._tarif.find(x => x.kode === b.dataset.edit));
      const h = e.target.closest('[data-del]'); if (h) confirmDlg('Hapus tarif ini? Tagihan yang sudah dibuat tidak berubah.', 'Hapus', true).then(async ok => { if (!ok) return; const r = await api('tarifHapus', { kode: h.dataset.del }); if (!r.success) return toast(r.message, 'err'); toast(r.message); await refreshBoot(); this.loadTarif(el); });
    });
    $('[data-poli]', el).addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) this.formPoli(el, App.boot.poli.find(p => p.kode === b.dataset.edit)); const o = e.target.closest('[data-off]'); if (o) this.nonaktif(el, o.dataset.off); });
    $('[data-lab]', el).addEventListener('click', e => {
      const b = e.target.closest('[data-edit]'); if (b) return this.formLab(el, el._lab.find(p => p.kode === b.dataset.edit));
      const h = e.target.closest('[data-del]'); if (h) confirmDlg('Hapus pemeriksaan ini dari master? Hasil lama tetap tersimpan.', 'Hapus', true).then(async ok => { if (!ok) return; const r = await api('labPanelHapus', { kode: h.dataset.del }); if (!r.success) return toast(r.message, 'err'); toast(r.message); await refreshBoot(); this.loadLab(el); });
    });
  },
  show(el) { this.renderPoli(el); },
  renderPoli(el) {
    $('[data-poli]', el).innerHTML = '<table class="tbl"><thead><tr><th>Kode</th><th>Nama Poli</th><th>Awalan</th><th>Ruang</th><th>Setelah loket</th><th class="r">Aksi</th></tr></thead><tbody>' + (App.boot.poli || []).map(p => '<tr><td class="mono">' + esc(p.kode) + '</td><td><b>' + esc(p.nama) + '</b></td><td><span class="badge b-ai">' + esc(p.prefix) + '</span></td><td>' + esc(p.ruang) + '</td><td>' + (p.alur === 'Langsung' ? badge('Langsung ke pemeriksa', 'ai') : badge('Via perawat', 'mut')) + '</td><td class="r"><div class="acts"><button class="icon-btn" data-edit="' + esc(p.kode) + '" aria-label="Ubah">' + ic('edit') + '</button><button class="icon-btn" data-off="' + esc(p.kode) + '" aria-label="Nonaktifkan" title="Nonaktifkan">' + ic('block') + '</button></div></td></tr>').join('') + '</tbody></table>';
  },
  async nonaktif(el, kode) {
    const p = App.boot.poli.find(x => x.kode === kode);
    if (!(await confirmDlg('Nonaktifkan “' + p.nama + '”? Poli tidak bisa dipilih lagi saat pendaftaran (data lama tetap aman).', 'Nonaktifkan', true))) return;
    const r = await api('poliSimpan', { kode: p.kode, nama: p.nama, prefix: p.prefix, ruang: p.ruang, alur: p.alur, aktif: 'Tidak' });
    if (!r.success) return toast(r.message, 'err'); toast('Poli dinonaktifkan.'); await refreshBoot(); this.renderPoli(el);
  },
  formPoli(el, p) {
    p = p || { kode: '', nama: '', prefix: '', ruang: '', alur: 'Perawat' };
    modal({ title: p.kode ? 'Ubah Poli' : 'Tambah Poli', body: '<div class="form-grid"><div class="field"><label>Kode *</label><input name="kode" value="' + esc(p.kode) + '"' + (p.kode ? ' readonly' : '') + ' placeholder="MATA" maxlength="10"></div><div class="field"><label>Awalan nomor (1 huruf) *</label><input name="prefix" value="' + esc(p.prefix) + '" maxlength="1" placeholder="E"></div><div class="field span2"><label>Nama poli *</label><input name="nama" value="' + esc(p.nama) + '" placeholder="Poli Mata"></div><div class="field span2"><label>Ruang</label><input name="ruang" value="' + esc(p.ruang) + '" placeholder="Ruang 5"></div><div class="field span2"><label>Alur bawaan setelah loket</label><select name="alur"><option value="Perawat"' + (p.alur !== 'Langsung' ? ' selected' : '') + '>Via perawat (TTV & triase dulu)</option><option value="Langsung"' + (p.alur === 'Langsung' ? ' selected' : '') + '>Langsung ke dokter / bidan</option></select><small class="muted">Hanya pilihan awal — petugas loket tetap bisa mengubahnya untuk tiap pasien.</small></div></div><p class="muted">Untuk mengaktifkan kembali poli yang dinonaktifkan, simpan ulang dengan kode yang sama.</p>',
      actions: [{ label: 'Batal' }, { label: 'Simpan', cls: 'btn-primary', icon: 'save', close: false, onClick: async m => {
        const g = n => $('[name="' + n + '"]', m).value; const r = await api('poliSimpan', { kode: g('kode'), nama: g('nama'), prefix: g('prefix'), ruang: g('ruang'), alur: g('alur'), aktif: 'Ya' });
        if (!r.success) { toast(r.message, 'err'); return false; } toast(r.message); closeModal(); await refreshBoot(); this.renderPoli(el); } }] });
  },
  async loadTarif(el) {
    const r = await api('tarifList'), box = $('[data-tarif]', el);
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    el._tarif = r.data;
    box.innerHTML = r.data.length ? '<table class="tbl"><thead><tr><th>Kode</th><th>Kategori</th><th>Nama</th><th>Poli</th><th class="r">Harga</th><th>Otomatis</th><th>Status</th><th class="r">Aksi</th></tr></thead><tbody>' + r.data.map(x => '<tr><td class="mono">' + esc(x.kode) + '</td><td>' + badge(x.kategori, 'ai') + '</td><td><b>' + esc(x.nama) + '</b></td><td>' + esc(x.poli ? nameOfPoli(x.poli) : 'Semua poli') + '</td><td class="r"><b>' + esc(rupiah(x.harga)) + '</b></td><td>' + (x.otomatis === 'Ya' ? badge('Setiap tagihan', 'warn') : '—') + '</td><td>' + badge(x.aktif === 'Ya' ? 'Aktif' : 'Nonaktif', x.aktif === 'Ya' ? 'ok' : 'mut') + '</td><td class="r"><div class="acts"><button class="icon-btn" data-edit="' + esc(x.kode) + '" aria-label="Ubah">' + ic('edit') + '</button><button class="icon-btn" data-del="' + esc(x.kode) + '" aria-label="Hapus">' + ic('delete') + '</button></div></td></tr>').join('') + '</tbody></table>' : emptyBox('payments', 'Belum ada tarif', 'Jalankan migrasiKeV3 atau klik “Tambah Tarif”.');
  },
  formTarif(el, x) {
    x = x || { kode: '', kategori: 'TINDAKAN', nama: '', poli: '', harga: 0, aktif: 'Ya', otomatis: 'Tidak' };
    const opt = (v, l, cur) => '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + l + '</option>';
    modal({ title: x.kode ? 'Ubah Tarif' : 'Tambah Tarif', body: '<div class="form-grid"><div class="field"><label>Kode (kosongkan = otomatis)</label><input name="kode" value="' + esc(x.kode) + '"' + (x.kode ? ' readonly' : '') + ' maxlength="20"></div>' +
      '<div class="field"><label>Kategori *</label><select name="kategori">' + opt('KONSULTASI', 'Konsultasi (per poli)', x.kategori) + opt('TINDAKAN', 'Tindakan (dipilih dokter/bidan)', x.kategori) + opt('ADMIN', 'Administrasi', x.kategori) + opt('LAINNYA', 'Lainnya', x.kategori) + '</select></div>' +
      '<div class="field span2"><label>Nama layanan *</label><input name="nama" value="' + esc(x.nama) + '" placeholder="Contoh: Nebulizer"></div>' +
      '<div class="field"><label>Berlaku di poli</label><select name="poli"><option value="">Semua poli</option>' + (App.boot.poli || []).map(p => opt(p.kode, p.nama, x.poli)).join('') + '</select></div>' +
      '<div class="field"><label>Harga (Rp) *</label><input name="harga" type="number" min="0" value="' + esc(x.harga) + '"></div>' +
      '<div class="field"><label>Status</label><select name="aktif">' + opt('Ya', 'Aktif', x.aktif) + opt('Tidak', 'Nonaktif', x.aktif) + '</select></div>' +
      '<label class="chk span2"><input type="checkbox" name="otomatis"' + (x.otomatis === 'Ya' ? ' checked' : '') + '> Tambahkan otomatis ke setiap tagihan (mis. biaya administrasi)</label></div><p class="muted">Konsultasi: isi poli agar tarif tepat per poli; tanpa poli = berlaku untuk poli yang belum punya tarif sendiri.</p>',
      actions: [{ label: 'Batal' }, { label: 'Simpan', cls: 'btn-primary', icon: 'save', close: false, onClick: async m => {
        const g = n => $('[name="' + n + '"]', m).value;
        const r = await api('tarifSimpan', { kode: g('kode'), kategori: g('kategori'), nama: g('nama'), poli: g('poli'), harga: g('harga'), aktif: g('aktif'), otomatis: $('[name="otomatis"]', m).checked ? 'Ya' : 'Tidak' });
        if (!r.success) { toast(r.message, 'err'); return false; } toast(r.message); closeModal(); await refreshBoot(); this.loadTarif(el); } }] });
  },
  async loadLab(el) {
    const r = await api('labMaster'); if (!r.success) { $('[data-lab]', el).innerHTML = retryBox(r.message); return; }
    el._lab = r.data;
    $('[data-lab]', el).innerHTML = r.data.length ? r.data.map(p => '<article class="panel-i"><div class="panel-h"><div><b>' + esc(p.nama) + '</b> <span class="badge b-mut mono">' + esc(p.kode) + '</span><small>Harga ' + esc(rupiah(p.harga)) + '</small></div><div class="acts"><button class="icon-btn" data-edit="' + esc(p.kode) + '" aria-label="Ubah">' + ic('edit') + '</button><button class="icon-btn" data-del="' + esc(p.kode) + '" aria-label="Hapus">' + ic('delete') + '</button></div></div>' +
      '<div class="table-wrap"><table class="tbl sm"><thead><tr><th>Parameter</th><th>Satuan</th><th>Nilai rujukan</th><th>Pilihan hasil</th></tr></thead><tbody>' + p.parameter.map(x => '<tr><td>' + esc(x.Parameter) + '</td><td>' + esc(x.Satuan) + '</td><td>' + esc(x.Teks_Rujukan || (x.Min !== '' && x.Maks !== '' ? x.Min + ' - ' + x.Maks : '')) + '</td><td>' + esc(x.Opsi || '—') + '</td></tr>').join('') + '</tbody></table></div></article>').join('') : emptyBox('biotech', 'Belum ada pemeriksaan');
  },
  formLab(el, p) {
    p = p || { kode: '', nama: '', harga: 0, parameter: [{ Parameter: '', Satuan: '', Min: '', Maks: '', Teks_Rujukan: '', Opsi: '' }] };
    const row = x => '<div class="lab-row"><input data-k="Parameter" value="' + esc(x.Parameter) + '" placeholder="Parameter"><input data-k="Satuan" value="' + esc(x.Satuan) + '" placeholder="Satuan"><input data-k="Min" inputmode="decimal" value="' + esc(x.Min) + '" placeholder="Min"><input data-k="Maks" inputmode="decimal" value="' + esc(x.Maks) + '" placeholder="Maks"><input data-k="Teks_Rujukan" value="' + esc(x.Teks_Rujukan) + '" placeholder="Teks rujukan / nilai normal"><input data-k="Opsi" value="' + esc(x.Opsi) + '" placeholder="Pilihan (pisah |)"><button class="icon-btn" data-rm aria-label="Hapus baris">' + ic('close') + '</button></div>';
    modal({ title: p.kode ? 'Ubah Pemeriksaan Lab' : 'Tambah Pemeriksaan Lab', wide: true, body:
      '<div class="form-grid"><div class="field"><label>Kode *</label><input name="kode" value="' + esc(p.kode) + '"' + (p.kode ? ' readonly' : '') + ' placeholder="LIPID" maxlength="12"></div><div class="field"><label>Harga paket (Rp)</label><input name="harga" type="number" min="0" value="' + esc(p.harga) + '"></div><div class="field span2"><label>Nama pemeriksaan *</label><input name="nama" value="' + esc(p.nama) + '" placeholder="Profil Lipid"></div></div>' +
      '<label class="lbl">Parameter</label><div class="lab-head"><span>Parameter</span><span>Satuan</span><span>Min</span><span>Maks</span><span>Teks rujukan</span><span>Pilihan</span><span></span></div><div data-rows>' + p.parameter.map(row).join('') + '</div><button class="btn btn-ghost btn-sm" data-addrow>' + ic('add') + 'Tambah parameter</button>' +
      '<p class="muted">Parameter angka: isi Min/Maks. Parameter pilihan (misal Negatif|Positif): isi “Pilihan” dan tulis nilai normalnya di “Teks rujukan”.</p>',
      onOpen: m => m.addEventListener('click', e => { if (e.target.closest('[data-addrow]')) $('[data-rows]', m).insertAdjacentHTML('beforeend', row({ Parameter: '', Satuan: '', Min: '', Maks: '', Teks_Rujukan: '', Opsi: '' })); const rm = e.target.closest('[data-rm]'); if (rm && $$('.lab-row', m).length > 1) rm.closest('.lab-row').remove(); }),
      actions: [{ label: 'Batal' }, { label: 'Simpan', cls: 'btn-primary', icon: 'save', close: false, onClick: async m => {
        const g = n => $('[name="' + n + '"]', m).value, parameter = $$('.lab-row', m).map(r => { const o = {}; $$('[data-k]', r).forEach(i => { o[i.dataset.k] = i.value.trim(); }); return o; });
        const r = await api('labPanelSimpan', { kode: g('kode'), nama: g('nama'), harga: g('harga'), parameter }); if (!r.success) { toast(r.message, 'err'); return false; }
        toast(r.message); closeModal(); await refreshBoot(); this.loadLab(el); } }] });
  }
});

/* ============================================================
   PENGGUNA
   ============================================================ */
const PERAN_LABEL = { ADMIN: 'Admin', LOKET: 'Petugas Loket', PERAWAT: 'Perawat', DOKTER: 'Dokter', BIDAN: 'Bidan', LAB: 'Petugas Laboratorium', KASIR: 'Kasir', FARMASI: 'Apoteker / Farmasi' };
registerPage('pengguna', {
  title: 'Manajemen Pengguna', icon: 'manage_accounts', roles: [],
  template() { return '<div class="page-h"><div><h1>Manajemen Pengguna</h1><p>Akun dan hak akses tiap peran. Nonaktifkan akun yang tidak dipakai lagi.</p></div><button class="btn btn-primary" data-add>' + ic('person_add') + 'Tambah Pengguna</button></div><section class="card"><div class="table-wrap" data-list>' + skeleton(3) + '</div></section>'; },
  init(el) {
    $('[data-add]', el).addEventListener('click', () => this.form(el, null));
    $('[data-list]', el).addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) this.form(el, el._rows.find(u => u.username === b.dataset.edit)); });
  },
  show(el) { this.load(el); },
  async load(el) {
    const r = await api('userList'); if (!r.success) { $('[data-list]', el).innerHTML = retryBox(r.message); return; }
    el._rows = r.data;
    $('[data-list]', el).innerHTML = '<table class="tbl"><thead><tr><th>Pengguna</th><th>Peran</th><th>Poli</th><th>Status</th><th class="r">Aksi</th></tr></thead><tbody>' + r.data.map(u => '<tr><td><b>' + esc(u.nama) + '</b><small class="mono">' + esc(u.username) + '</small></td><td>' + badge(PERAN_LABEL[u.peran] || u.peran, 'ai') + '</td><td>' + esc(u.poli ? nameOfPoli(u.poli) : '—') + '</td><td>' + badge(u.aktif === 'Ya' ? 'Aktif' : 'Nonaktif', u.aktif === 'Ya' ? 'ok' : 'mut') + '</td><td class="r"><button class="icon-btn" data-edit="' + esc(u.username) + '" aria-label="Ubah ' + esc(u.nama) + '">' + ic('edit') + '</button></td></tr>').join('') + '</tbody></table>';
  },
  form(el, u) {
    const baru = !u; u = u || { username: '', nama: '', peran: 'LOKET', poli: '', aktif: 'Ya' };
    modal({ title: baru ? 'Tambah Pengguna' : 'Ubah Pengguna', body:
      '<div class="form-grid"><div class="field"><label>Username *</label><input name="username" value="' + esc(u.username) + '"' + (baru ? '' : ' readonly') + ' placeholder="huruf kecil, tanpa spasi" autocapitalize="none"></div><div class="field"><label>Nama lengkap *</label><input name="nama" value="' + esc(u.nama) + '"></div>' +
      '<div class="field"><label>Peran *</label><select name="peran">' + Object.keys(PERAN_LABEL).map(k => '<option value="' + k + '"' + (u.peran === k ? ' selected' : '') + '>' + PERAN_LABEL[k] + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Poli (untuk dokter / bidan)</label><select name="poli"><option value="">—</option>' + (App.boot.poli || []).map(p => '<option value="' + esc(p.kode) + '"' + (u.poli === p.kode ? ' selected' : '') + '>' + esc(p.nama) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Status</label><select name="aktif"><option value="Ya"' + (u.aktif === 'Ya' ? ' selected' : '') + '>Aktif</option><option value="Tidak"' + (u.aktif === 'Tidak' ? ' selected' : '') + '>Nonaktif</option></select></div>' +
      '<div class="field"><label>' + (baru ? 'Password awal *' : 'Reset password (kosongkan bila tidak diubah)') + '</label><input name="password" type="password" autocomplete="new-password" placeholder="min. 6 karakter"></div></div><p class="muted">Dokter/bidan dengan poli terisi hanya melihat antrian poli tersebut. Bidan memakai halaman pemeriksaan yang sama dengan dokter (SOAP, resep, order lab).</p>',
      actions: [{ label: 'Batal' }, { label: 'Simpan', cls: 'btn-primary', icon: 'save', close: false, onClick: async m => {
        const g = n => $('[name="' + n + '"]', m).value; const r = await api('userSimpan', { username: g('username'), nama: g('nama'), peran: g('peran'), poli: g('poli'), aktif: g('aktif'), password: g('password') });
        if (!r.success) { toast(r.message, 'err'); return false; } toast(r.message); closeModal(); await refreshBoot(); this.load(el); } }] });
  }
});

/* ============================================================
   PENGATURAN KLINIK
   ============================================================ */
registerPage('pengaturan', {
  title: 'Pengaturan', icon: 'settings', roles: [],
  template() {
    return '<div class="page-h"><div><h1>Pengaturan Klinik</h1><p>Identitas klinik untuk kop dokumen & layar TV.</p></div></div><section class="card"><div data-form>' + skeleton(3) + '</div></section>' +
      '<section class="card"><div class="card-h">' + ic('badge') + '<div><h2>Logo Klinik</h2><p>Tampil di kop semua dokumen PDF (kartu berobat, resep, surat, hasil lab, kuitansi)</p></div></div><div data-logo>' + skeleton(1) + '</div></section>' +
      '<section class="card"><div class="card-h">' + ic('confirmation_number') + '<div><h2>Kios Ambil Nomor Antrian</h2><p>Halaman layar sentuh untuk pasien (tablet / PC di dekat pintu masuk)</p></div></div><div data-kios>' + skeleton(1) + '</div></section>' +
      '<section class="card"><div class="card-h">' + ic('speed') + '<div><h2>Diagnostik kecepatan</h2><p>Waktu respons server pada sesi ini (untuk menelusuri masalah lambat)</p></div><button class="btn btn-ghost btn-sm" data-perf>' + ic('refresh') + 'Muat</button></div><div data-perfout class="muted">Klik “Muat”.</div></section>';
  },
  init(el) {
    $('[data-perf]', el).addEventListener('click', () => {
      const by = {}; Perf.rows.forEach(r => { (by[r.action] = by[r.action] || []).push(r); });
      const avg = (a, k) => { const v = a.map(x => x[k]).filter(x => x != null); return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : '—'; };
      $('[data-perfout]', el).innerHTML = '<table class="tbl sm"><thead><tr><th>Aksi</th><th class="r">Panggilan</th><th class="r">Total (ms)</th><th class="r">Server (ms)</th><th class="r">Jaringan (ms)</th></tr></thead><tbody>' + Object.keys(by).map(k => '<tr><td>' + esc(k) + '</td><td class="r">' + by[k].length + '</td><td class="r">' + avg(by[k], 'total') + '</td><td class="r">' + avg(by[k], 'server') + '</td><td class="r">' + avg(by[k], 'net') + '</td></tr>').join('') + '</tbody></table>';
    });
  },
  /** Kecilkan gambar ke maks. 400 px lalu ubah ke PNG (base64 tanpa awalan). */
  siapkanLogo(file) {
    return new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => {
        const sk = Math.min(1, 400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * sk)); c.height = Math.max(1, Math.round(img.height * sk));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); res(c.toDataURL('image/png').split(',')[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Gambar tidak bisa dibaca. Gunakan berkas PNG atau JPG.')); };
      img.src = u;
    });
  },
  async muatLogo(el) {
    const box = $('[data-logo]', el), r = await api('logoGet');
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    const ada = r.data && r.data.ada;
    box.innerHTML = '<div class="logo-row" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">' +
      '<div style="min-width:120px;min-height:64px;display:flex;align-items:center;justify-content:center;border:1px dashed #CBD5E1;border-radius:12px;padding:8px;background:#fff">' +
      (ada ? '<img src="' + r.data.uri + '" alt="Logo klinik" style="max-height:64px;max-width:200px">' : '<span class="muted">Belum ada logo</span>') + '</div>' +
      '<div class="acts"><label class="btn btn-primary btn-sm" style="cursor:pointer">' + ic('upload') + (ada ? 'Ganti logo' : 'Unggah logo') + '<input type="file" data-logofile accept="image/png,image/jpeg" hidden></label>' +
      (ada ? '<button class="btn btn-ghost btn-sm" data-logohapus>' + ic('delete') + 'Hapus logo</button>' : '') + '</div></div>' +
      '<p class="muted" style="font-size:12px">Gunakan PNG berlatar transparan (persegi atau melebar). Gambar otomatis dikecilkan. Berlaku untuk dokumen yang dicetak setelah logo disimpan.</p>';
    $('[data-logofile]', box).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const s = await this.siapkanLogo(f), x = await api('logoSimpan', { base64: s });
        if (!x.success) return toast(x.message, 'err'); toast(x.message); this.muatLogo(el);
      } catch (err) { toast(err.message, 'err'); }
    };
    const h = $('[data-logohapus]', box);
    if (h) h.onclick = async () => {
      if (!(await confirmDlg('Hapus logo klinik? Dokumen berikutnya akan tampil tanpa logo.', 'Hapus', true))) return;
      const x = await api('logoHapus'); if (!x.success) return toast(x.message, 'err'); toast(x.message); this.muatLogo(el);
    };
  },
  async muatKios(el) {
    const box = $('[data-kios]', el), r = await api('kiosInfo');
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    const base = location.origin + location.pathname.replace(/index\.html$/, ''), url = base + '?kiosk=' + r.data.kode, urlCetak = url + '&cetak=1';
    box.innerHTML = '<div class="field"><label>Tautan kios</label><input readonly value="' + esc(url) + '" onfocus="this.select()"></div>' +
      '<p class="muted">Buka tautan ini di tablet/PC kios lalu tekan F11 (layar penuh). Tambahkan <b>&amp;cetak=1</b> bila kios memiliki printer tiket — nomor tercetak otomatis.</p>' +
      '<div class="acts"><button class="btn btn-primary btn-sm" data-k="buka">' + ic('open_in_new') + 'Buka kios</button><button class="btn btn-ghost btn-sm" data-k="salin">' + ic('link') + 'Salin tautan</button><button class="btn btn-ghost btn-sm" data-k="salin2">' + ic('print') + 'Salin tautan + cetak otomatis</button><button class="btn btn-ghost btn-sm" data-k="ganti">' + ic('restart_alt') + 'Ganti kode kios</button></div>' +
      '<p class="muted" style="font-size:12px">Kode kios menjaga agar hanya perangkat Anda yang dapat menerbitkan nomor. Bila tautan bocor, ganti kodenya lalu perbarui tautan di perangkat kios. Kios dibatasi 10 nomor per menit dan 80 nomor yang menunggu didaftarkan.</p>';
    box.onclick = async e => {
      const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k;
      if (k === 'buka') return window.open(url, '_blank', 'noopener');
      if (k === 'salin' || k === 'salin2') return navigator.clipboard.writeText(k === 'salin' ? url : urlCetak).then(() => toast('Tautan disalin.'), () => modal({ title: 'Tautan kios', body: '<input readonly value="' + esc(k === 'salin' ? url : urlCetak) + '" onfocus="this.select()">' }));
      if (k === 'ganti') { if (!(await confirmDlg('Ganti kode kios? Tautan kios yang lama langsung tidak berlaku.', 'Ganti kode', true))) return; const g = await api('kiosGanti'); if (!g.success) return toast(g.message, 'err'); toast(g.message); this.muatKios(el); }
    };
  },
  async show(el) {
    const r = await api('configGet'); const box = $('[data-form]', el);
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    const c = r.data, f = (n, l, v, extra, hint) => '<div class="field ' + (extra || '') + '"><label>' + l + '</label>' + (n === 'PENGUMUMAN' ? '<textarea name="' + n + '" rows="2">' + esc(v) + '</textarea>' : '<input name="' + n + '" value="' + esc(v) + '">') + (hint ? '<small class="muted">' + hint + '</small>' : '') + '</div>';
    box.innerHTML = '<div class="form-grid">' + f('NAMA_KLINIK', 'Nama klinik', c.NAMA_KLINIK) + f('TELP_KLINIK', 'Telepon', c.TELP_KLINIK) + f('ALAMAT_KLINIK', 'Alamat', c.ALAMAT_KLINIK, 'span2') + f('PENGUMUMAN', 'Teks pengumuman di layar TV', c.PENGUMUMAN, 'span2') + f('FRONTEND_URL', 'URL situs ini (untuk QR verifikasi dokumen)', c.FRONTEND_URL, 'span2', 'Contoh: https://namaanda.github.io/erm-klinik/ — QR pada dokumen PDF akan membuka halaman verifikasi keaslian.') + '<div class="field span2"><label>Kasir & pembayaran</label><select name="KASIR_AKTIF"><option value="Ya"' + (c.KASIR_AKTIF !== 'Tidak' ? ' selected' : '') + '>Aktif — pasien non-BPJS membayar di kasir sebelum farmasi</option><option value="Tidak"' + (c.KASIR_AKTIF === 'Tidak' ? ' selected' : '') + '>Nonaktif — tanpa kasir (alur lama)</option></select><small class="muted">Pasien BPJS selalu langsung ke farmasi.</small></div></div><div class="acts"><button class="btn btn-primary" data-save>' + ic('save') + 'Simpan Pengaturan</button></div>';
    this.muatKios(el); this.muatLogo(el);
    $('[data-save]', el).onclick = e => busy(e.currentTarget, async () => {
      const d = {}; $$('[name]', box).forEach(i => { d[i.name] = i.value; });
      const s = await api('configSimpan', d); if (!s.success) return toast(s.message, 'err'); toast(s.message); await refreshBoot();
    });
  }
});
