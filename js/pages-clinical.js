'use strict';
/* ============================================================
   Halaman: Pemeriksaan Dokter (EMR) · Laboratorium · Farmasi & Stok Obat
   ============================================================ */

function alergiCocok(alergi, nama) {
  const tok = String(alergi || '').toLowerCase().split(/[,;\n\/]+/).map(s => s.trim()).filter(s => s.length >= 3), n = String(nama || '').toLowerCase();
  return tok.find(t => n.indexOf(t.split(' ')[0]) > -1) || '';
}
function flagKind(f) { return f === 'Normal' ? 'ok' : f === 'Rendah' ? 'info' : f ? 'err' : 'mut'; }
function loadTarif(el) {
  return swr('tarif', 'tarifList', {}, d => { App.tarif = d; const pg = $('.page[data-page="dokter"]'); if (pg && pg._st && pg._st.data) App.pages.dokter.renderLayanan(pg); }, { fresh: 300000, silent: true });
}
function loadObat(force) {
  return swr('obat', 'obatList', {}, d => { App.obat = d; const dl = $('#dl-obat'); if (dl) dl.innerHTML = d.map(o => '<option value="' + esc(o.nama) + '">' + esc(o.kategori || '') + ' • stok ' + o.stok + ' ' + esc(o.satuan) + '</option>').join(''); }, { fresh: 120000, force: force, silent: true });
}
function riwayatKartu(rw) {
  return '<article class="tl"><header><span class="badge b-info">' + esc(fmtTgl(rw.tanggal)) + ' • ' + esc(rw.poli) + '</span><small>' + esc(rw.dokter) + '</small></header>' +
    '<div class="tl-l">Diagnosis</div><div>' + (rw.diagnosis.length ? rw.diagnosis.map(x => '<b>' + esc((x.kode ? x.kode + ' ' : '') + x.nama) + '</b>').join('<br>') : '<span class="muted">—</span>') + '</div>' +
    '<div class="tl-l">Terapi diberikan</div><div>' + (rw.terapi.length ? esc(rw.terapi.join(', ')) : '<span class="muted">—</span>') + '</div>' +
    (rw.labAbnormal && rw.labAbnormal.length ? '<div class="tl-lab">' + ic('science') + rw.labAbnormal.map(l => esc(l.parameter + ' ' + l.hasil + ' (' + l.flag + ')')).join('; ') + '</div>' : (rw.adaLab ? '<div class="tl-ok">' + ic('check_circle') + 'Lab dalam batas normal</div>' : '<div class="tl-ok">' + ic('check_circle') + 'Tanpa lab / keluhan teratasi</div>')) + '</article>';
}

/* ============================================================
   DOKTER
   ============================================================ */
registerPage('dokter', {
  title: 'Pemeriksaan Dokter / Bidan', icon: 'stethoscope', roles: ['DOKTER', 'BIDAN'],
  template() {
    return '<div class="page-h"><div><h1>Pemeriksaan Dokter</h1><p>SOAP, diagnosis ICD-10, order laboratorium, dan e-resep dalam satu layar.</p></div><button class="btn btn-ghost" data-refresh>' + ic('refresh') + 'Segarkan</button></div>' +
      '<datalist id="dl-obat"></datalist>' +
      '<div class="split"><aside class="roster card"><label class="search">' + ic('search') + '<input type="search" data-q placeholder="Cari No. RM / nama" aria-label="Cari"></label><div data-list>' + skeleton(3) + '</div></aside>' +
      '<div class="detail" data-detail>' + emptyBox('touch_app', 'Pilih pasien dari daftar', 'Pasien yang sudah selesai TTV akan muncul di sini.') + '</div></div>';
  },
  init(el) {
    el._st = { rows: [], sel: '', data: null, dx: [], resep: [], panel: {} };
    $('[data-refresh]', el).addEventListener('click', () => this.load(el, true));
    $('[data-q]', el).addEventListener('input', debounce(() => this.renderList(el), 200));
    $('[data-list]', el).addEventListener('click', e => { const b = e.target.closest('.rq'); if (b) this.pilih(el, b.dataset.id); });
    const det = $('[data-detail]', el);
    det.addEventListener('click', e => this.klik(el, e));
    det.addEventListener('input', e => this.input(el, e));
    det.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-icd]')) { e.preventDefault(); this.tambahDx(el, e.target.value.trim(), true); } });
  },
  show(el, param) { this.load(el, false); loadObat(false); loadTarif(el); Poll.set('dokter', () => this.load(el, true, true), 15000, 60000); if (param && param !== el._st.sel) this.pilih(el, param); },
  async load(el, force, silent) {
    await swr('antrian:dokter', 'antrianList', { tahap: 'Dokter' }, d => { el._st.rows = d.rows; this.renderList(el); }, { fresh: 15000, force, silent, onError: r => { $('[data-list]', el).innerHTML = retryBox(r.message); } });
  },
  renderList(el) {
    const st = el._st, q = ($('[data-q]', el).value || '').toLowerCase(), rows = (st.rows || []).filter(r => !q || (r.nama + r.rm + r.no).toLowerCase().indexOf(q) > -1);
    $('[data-list]', el).innerHTML = (rows.length ? '<div class="list-h">' + rows.length + ' pasien menunggu</div>' + rows.map(r => rosterItem(r, r.id === st.sel)).join('') : emptyBox('inbox', 'Tidak ada pasien menunggu', 'Belum ada pasien di antrian dokter.'));
  },
  async pilih(el, id) {
    const st = el._st; st.sel = id; this.renderList(el);
    const box = $('[data-detail]', el); box.innerHTML = skeleton(5);
    const r = await api('dokterDetail', { id });
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    st.data = r.data;
    const pem = r.data.pem, an = pem.anamnesis || {};
    st.dx = (pem.diagnosis || []).slice();
    st.resep = r.data.resep ? r.data.resep.items.map(x => Object.assign({}, x)) : [];
    st.panel = {}; st.editTTV = false; st.layanan = {};
    (r.data.pem.layanan || []).forEach(l => { st.layanan[l.kode] = l.qty; });
    const row = (st.rows || []).find(x => x.id === id);
    if (row && row.status === 'Dipanggil') api('mulai', { id }).then(() => clearDataCache());
    this.renderDetail(el, an);
  },
  renderDetail(el, an) {
    const st = el._st, d = st.data, p = d.pasien, k = d.kunjungan, pem = d.pem, t = pem.ttv || {};
    const anak = umurTahun(p.tgl_lahir) < 12, alergi = p.alergi;
    const sDef = pem.S || [an.keluhan, an.riwayat ? 'Riwayat: ' + an.riwayat : ''].filter(Boolean).join('\n');
    const oDef = pem.O || (deTtv(t) ? 'TTV: ' + deTtv(t) + '\n' : '');
    const ttvTile = (label, val, unit, f) => '<div class="tile ro' + (f && f[1] === 'err' ? ' bad' : '') + '"><div class="tile-h"><span>' + label + '</span>' + (f ? badge(f[0], f[1]) : '') + '</div><div class="tile-in"><b>' + (val === '' || val == null ? '—' : esc(val)) + '</b><em>' + unit + '</em></div></div>';
    const imt = imtOf(t.bb, t.tb);
    const ord = d.orders || [];
    const tahapLab = k.tahap === 'Lab';
    $('[data-detail]', el).innerHTML =
      '<section class="card pasien-h"><div class="av lg">' + esc(inisial(p.nama)) + '</div><div class="grow"><h2>' + esc(p.nama) + ' ' + badge(p.penjamin || 'Umum', 'info') + ' ' + badge(k.no, 'ai') + '</h2>' +
      '<p>' + esc(umurTeks(p.tgl_lahir)) + ' • ' + esc(jkTeks(p.jk)) + ' • No. RM <b>' + esc(p.no_rm) + '</b> • ' + esc(nameOfPoli(k.poli)) + '</p>' +
      '<p class="keluhan">“' + esc(k.keluhan || an.keluhan || '—') + '”</p></div><button class="btn btn-ghost btn-sm" data-do="arsip">' + ic('folder_open') + 'Buka Arsip Lengkap</button></section>' +
      (alergi ? '<div class="alert alert-err">' + ic('warning') + '<div><b>Peringatan alergi pasien</b><span>' + esc(alergi) + '</span></div></div>' : '') +
      (tahapLab ? '<div class="alert alert-warn">' + ic('science') + '<div><b>Menunggu hasil laboratorium</b><span>Pasien sedang di laboratorium. Nomor ' + esc(k.no) + ' akan kembali ke antrian Anda setelah hasil divalidasi.</span></div></div>' : '') +
      '<section class="card" data-ttvsec></section>' +
      '<section class="card"><div class="card-h">' + ic('history') + '<div><h2>Linimasa Riwayat Rekam Medis</h2><p>3 kunjungan terakhir</p></div></div>' +
        (d.riwayat.length ? '<div class="tl-row">' + d.riwayat.map(riwayatKartu).join('') + '</div>' : emptyBox('history', 'Belum ada kunjungan sebelumnya', 'Ini kunjungan pertama pasien.')) + '</section>' +
      '<div class="grid-2">' +
      '<section class="card"><div class="card-h">' + ic('clinical_notes') + '<div><h2>Form SOAP Klinis</h2></div></div>' +
        '<div class="field"><label><span class="soap">S</span> Subjektif (anamnesis & keluhan)</label><textarea name="S" rows="4">' + esc(sDef) + '</textarea></div>' +
        '<div class="field"><label><span class="soap">O</span> Objektif (pemeriksaan fisik)</label><textarea name="O" rows="4">' + esc(oDef) + '</textarea></div>' +
        '<div class="field"><label><span class="soap">A</span> Asesmen / Diagnosis kerja (ICD-10) <b class="req">*</b></label><div class="chips" data-dx></div>' +
          '<div class="icd"><label class="search">' + ic('search') + '<input data-icd placeholder="Cari kode atau nama (mis. J06.9, ISPA) — Enter untuk teks bebas" autocomplete="off" aria-label="Cari ICD-10"></label><div class="icd-r" data-icdr hidden></div></div></div>' +
        '<div class="field"><label><span class="soap">P</span> Plan / Tindakan & edukasi</label><textarea name="P" rows="3">' + esc(pem.P || '') + '</textarea></div>' +
        '<div class="field"><label>Catatan dokter</label><input name="catatan" value="' + esc(pem.catatan || '') + '"></div></section>' +
      '<div class="col">' +
      (App.boot.kasir ? '<section class="card"><div class="card-h">' + ic('vaccines') + '<div><h2>Tindakan & Layanan</h2><p>Dipilih di sini agar masuk tagihan kasir</p></div></div><div class="lab-opts" data-layanan></div></section>' : '') +
      '<section class="card"><div class="card-h">' + ic('biotech') + '<div><h2>Order Laboratorium</h2></div></div>' +
        '<div class="lab-opts">' + (App.boot.panel || []).map(x => '<label class="lab-opt"><input type="checkbox" data-panel="' + esc(x.kode) + '"><span><b>' + esc(x.nama) + '</b><small>' + esc(x.parameter.slice(0, 5).join(', ')) + '</small></span></label>').join('') + '</div>' +
        '<label class="chk danger"><input type="checkbox" name="cito"> ' + ic('bolt') + 'CITO (segera)</label><div class="field"><input name="catlab" placeholder="Catatan klinis untuk lab (opsional)"></div>' +
        (ord.length ? '<div class="ord">' + ord.map(o => '<div class="ord-i"><div><b>' + esc(o.id) + '</b> ' + (o.cito ? badge('CITO', 'err') : '') + '<small>' + esc(o.panelNama.join(', ')) + '</small></div><div>' + badge(o.status, o.status === 'Tervalidasi' ? 'ok' : 'warn') + '</div>' +
          (o.status === 'Tervalidasi' ? '<div class="ord-h">' + o.hasil.map(h => '<span class="hv ' + flagKind(h.flag) + '">' + esc(h.parameter) + ' <b>' + esc(h.hasil) + '</b> ' + esc(h.satuan) + (h.flag && h.flag !== 'Normal' ? ' (' + esc(h.flag) + ')' : '') + '</span>').join('') + '</div><div class="acts"><button class="btn btn-ghost btn-sm" data-do="pdflab" data-id="' + esc(o.id) + '">' + ic('print') + 'PDF hasil</button></div>' : '') + '</div>').join('') + '</div>' : '') + '</section>' +
      '<section class="card"><div class="card-h">' + ic('medication') + '<div><h2>E-Resep Terintegrasi</h2></div><button class="btn btn-primary btn-sm" data-do="tambahObat">' + ic('add') + 'Tambah Obat</button></div>' +
        '<div class="alert alert-ok sm" data-alertresep>' + ic('verified_user') + '<span>Obat dicek terhadap alergi pasien' + (alergi ? ' (' + esc(alergi) + ')' : '') + '.</span></div><div data-resep></div></section></div></div>' +
      '<div class="sticky-bar"><div class="who">' + ic('badge') + '<span><b>' + esc(App.user.nama) + '</b><small>' + (App.user.peran === 'BIDAN' ? 'Bidan' : 'Dokter') + ' • ' + esc(k.no) + ' • ' + esc(nameOfPoli(k.poli)) + '</small></span></div><div class="acts">' +
        '<button class="btn btn-ghost" data-do="panggil">' + ic('volume_up') + 'Panggil Ulang</button>' +
        '<button class="btn btn-ghost" data-do="cetak">' + ic('print') + 'Cetak Surat / Resep</button>' +
        '<button class="btn btn-ghost" data-do="simpan">' + ic('save') + 'Simpan</button>' +
        '<button class="btn btn-indigo" data-do="lab">' + ic('biotech') + 'Kirim ke Laboratorium</button>' +
        '<button class="btn btn-primary" data-do="selesai">' + ic('task_alt') + 'Selesaikan Kunjungan</button></div></div>';
    this.renderTTV(el); this.renderDx(el); this.renderResep(el); this.renderLayanan(el);
  },
  renderLayanan(el) {
    const st = el._st, box = $('[data-layanan]', el); if (!box || !st.data) return;
    if (!App.tarif) { box.innerHTML = skeleton(1); return; }
    const k = st.data.kunjungan, list = App.tarif.filter(t => t.kategori === 'TINDAKAN' && (!t.poli || t.poli === k.poli));
    box.innerHTML = list.length ? list.map(t => { const on = st.layanan[t.kode] != null; return '<label class="lab-opt"><input type="checkbox" data-lay="' + esc(t.kode) + '"' + (on ? ' checked' : '') + '><span><b>' + esc(t.nama) + '</b></span><input class="qty" type="number" min="1" max="20" data-layq="' + esc(t.kode) + '" value="' + (on ? st.layanan[t.kode] : 1) + '"' + (on ? '' : ' hidden') + ' aria-label="Jumlah"></label>'; }).join('') : '<p class="muted">Belum ada tindakan pada master tarif untuk poli ini.</p>';
  },
  /** TTV: tampil (dari perawat) atau isian ringkas bila pasien datang langsung ke pemeriksa. */
  renderTTV(el) {
    const st = el._st; if (!st.data) return;
    const d = st.data, pem = d.pem, t = pem.ttv || {}, anak = umurTahun(d.pasien.tgl_lahir) < 12, box = $('[data-ttvsec]', el);
    if (!box) return;
    const ada = k => t[k] !== '' && t[k] != null;
    const kosong = !ada('td_s') && !ada('nadi') && !ada('suhu');
    if (kosong || st.editTTV) {
      const f = (k, l, u, ph) => '<div class="tile"><div class="tile-h"><span>' + l + '</span></div><div class="tile-in"><input data-ttv="' + k + '" inputmode="decimal" value="' + esc(ada(k) ? t[k] : '') + '" placeholder="' + (ph || '') + '" aria-label="' + l + '"><em>' + u + '</em></div></div>';
      box.innerHTML = '<div class="card-h">' + ic('monitor_heart') + '<div><h2>' + (kosong ? 'Catat TTV' : 'Ubah TTV') + '</h2><p>' + (kosong ? 'Pasien tidak lewat perawat — catat tanda vital di sini.' : 'Perubahan akan menggantikan data sebelumnya.') + '</p></div></div><div class="tiles">' +
        '<div class="tile"><div class="tile-h"><span>Tekanan Darah</span></div><div class="tile-in"><input data-ttv="td_s" inputmode="numeric" value="' + esc(ada('td_s') ? t.td_s : '') + '" aria-label="Sistolik"><span>/</span><input data-ttv="td_d" inputmode="numeric" value="' + esc(ada('td_d') ? t.td_d : '') + '" aria-label="Diastolik"><em>mmHg</em></div></div>' +
        f('nadi', 'Nadi', 'x/mnt') + f('suhu', 'Suhu', '°C') + f('spo2', 'SpO₂', '%') + f('rr', 'Laju Napas', 'x/mnt') +
        '<div class="tile"><div class="tile-h"><span>BB / TB</span></div><div class="tile-in"><input data-ttv="bb" inputmode="decimal" value="' + esc(ada('bb') ? t.bb : '') + '" aria-label="Berat badan"><span>/</span><input data-ttv="tb" inputmode="decimal" value="' + esc(ada('tb') ? t.tb : '') + '" aria-label="Tinggi badan"><em>kg · cm</em></div></div></div>' +
        '<div class="acts"><button class="btn btn-primary btn-sm" data-do="simpanTTV">' + ic('save') + 'Simpan TTV</button>' + (kosong ? '' : '<button class="btn btn-ghost btn-sm" data-do="batalTTV">Batal</button>') + '</div>';
      return;
    }
    const tile = (label, val, unit, fl) => '<div class="tile ro' + (fl && fl[1] === 'err' ? ' bad' : '') + '"><div class="tile-h"><span>' + label + '</span>' + (fl ? badge(fl[0], fl[1]) : '') + '</div><div class="tile-in"><b>' + (val === '' || val == null ? '—' : esc(val)) + '</b><em>' + unit + '</em></div></div>';
    const imt = imtOf(t.bb, t.tb);
    box.innerHTML = '<div class="card-h">' + ic('monitor_heart') + '<div><h2>Tanda-Tanda Vital</h2><p>' + (pem.perawat ? 'Dicatat oleh ' + esc(pem.perawat) + ' • ' + esc(fmtJam(pem.waktuTTV)) + ' WIB' : '') + '</p></div><button class="btn btn-ghost btn-sm" data-do="ubahTTV">' + ic('edit') + 'Ubah</button></div><div class="tiles">' +
      tile('Tekanan Darah', ada('td_s') ? t.td_s + '/' + t.td_d : '', 'mmHg', anak ? null : tdFlag(t.td_s, t.td_d)) + tile('Nadi', t.nadi, 'x/mnt', ttvFlag('nadi', t.nadi, anak)) + tile('Suhu', t.suhu, '°C', ttvFlag('suhu', t.suhu, anak)) +
      tile('SpO₂', t.spo2, '%', ttvFlag('spo2', t.spo2, anak)) + tile('Antropometri', ada('bb') ? t.bb + ' / ' + (t.tb || '—') : '', 'kg / cm', imt ? ['IMT ' + imt.v, imt.tone] : null) + tile('Laju Napas', t.rr, 'x/mnt', ttvFlag('rr', t.rr, anak)) + '</div>';
  },
  renderDx(el) {
    $('[data-dx]', el).innerHTML = el._st.dx.length ? el._st.dx.map((x, i) => '<span class="chip ' + (i === 0 ? 'chip-p' : '') + '">' + (x.kode ? '<b>' + esc(x.kode) + '</b> ' : '') + esc(x.nama) + '<button data-rmdx="' + i + '" aria-label="Hapus diagnosis">' + ic('close') + '</button></span>').join('') : '<span class="muted">Belum ada diagnosis — cari kode ICD-10 di bawah.</span>';
  },
  tambahDx(el, v, bebas) {
    if (!v) return; const st = el._st; if (st.dx.length >= 10) return toast('Maksimal 10 diagnosis.', 'warn');
    let item = null;
    if (Array.isArray(v)) item = { kode: v[0], nama: v[1] };
    else if (bebas) { const m = ICD10.find(x => x[0].toLowerCase() === v.toLowerCase()); item = m ? { kode: m[0], nama: m[1] } : { kode: '', nama: v }; }
    if (!item || st.dx.some(x => x.kode === item.kode && x.nama === item.nama)) return;
    st.dx.push(item); this.renderDx(el);
    $('[data-icd]', el).value = ''; const r = $('[data-icdr]', el); r.hidden = true; r.innerHTML = '';
  },
  renderResep(el) {
    const st = el._st; if (!st.data) return;                     // pasien sudah ditutup (mis. kunjungan selesai) sebelum timer berjalan
    const alergi = st.data.pasien.alergi, box = $('[data-resep]', el);
    if (!box) return;
    if (!st.resep.length) { box.innerHTML = '<div class="muted pad">Belum ada obat. Klik “Tambah Obat”.</div>'; return; }
    let warn = 0;
    box.innerHTML = st.resep.map((o, i) => {
      const al = alergiCocok(alergi, o.nama); if (al) warn++;
      const m = (App.obat || []).find(x => x.nama.toLowerCase() === String(o.nama).toLowerCase());
      const stokLow = m && Number(o.jumlah) > m.stok;
      return '<div class="rx' + (al ? ' rx-warn' : '') + '" data-ri="' + i + '"><div class="rx-h"><input list="dl-obat" data-f="nama" value="' + esc(o.nama) + '" placeholder="Nama obat (ketik untuk mencari)" aria-label="Nama obat"><button class="icon-btn" data-delrx="' + i + '" aria-label="Hapus obat">' + ic('delete') + '</button></div>' +
        (al ? '<div class="rx-al">' + ic('warning') + 'Pasien alergi “' + esc(al) + '” — pertimbangkan obat pengganti.</div>' : '') +
        '<div class="rx-g"><label>Dosis<input data-f="dosis" value="' + esc(o.dosis) + '" placeholder="500 mg"></label><label>Aturan pakai<input data-f="aturan" value="' + esc(o.aturan) + '" placeholder="3 x 1 sesudah makan"></label>' +
        '<label>Jumlah<input data-f="jumlah" inputmode="decimal" value="' + esc(o.jumlah || '') + '"></label><label>Satuan<input data-f="satuan" value="' + esc(o.satuan) + '" placeholder="tablet"></label></div>' +
        '<div class="rx-f"><label class="chk"><input type="checkbox" data-f="racikan"' + (o.racikan ? ' checked' : '') + '> Racikan</label>' + (m ? '<small class="' + (stokLow ? 'txt-err' : 'muted') + '">Stok ' + m.stok + ' ' + esc(m.satuan) + (stokLow ? ' — kurang' : '') + '</small>' : (o.nama ? '<small class="muted">Obat di luar master (tanpa pemotongan stok)</small>' : '')) + '</div></div>';
    }).join('');
    const a = $('[data-alertresep]', el); a.className = 'alert sm ' + (warn ? 'alert-err' : 'alert-ok'); a.innerHTML = ic(warn ? 'warning' : 'verified_user') + '<span>' + (warn ? warn + ' obat cocok dengan riwayat alergi pasien — periksa kembali.' : 'Tidak ada obat yang cocok dengan riwayat alergi pasien.') + '</span>';
  },
  input(el, e) {
    const st = el._st, t = e.target;
    if (t.matches('[data-lay]')) { const q = $('[data-layq="' + t.dataset.lay + '"]', el); if (t.checked) st.layanan[t.dataset.lay] = Math.max(1, Number(q.value) || 1); else delete st.layanan[t.dataset.lay]; q.hidden = !t.checked; return; }
    if (t.matches('[data-layq]')) { if (st.layanan[t.dataset.layq] != null) st.layanan[t.dataset.layq] = Math.max(1, Math.min(20, Number(t.value) || 1)); return; }
    if (t.matches('[data-icd]')) {
      const q = t.value.trim().toLowerCase(), box = $('[data-icdr]', el);
      if (q.length < 2) { box.hidden = true; return; }
      const hits = ICD10.filter(x => x[0].toLowerCase().indexOf(q) === 0 || x[1].toLowerCase().indexOf(q) > -1).slice(0, 8);
      box.hidden = false; box._hits = hits;
      box.innerHTML = hits.map((x, i) => '<button type="button" data-pick="' + i + '"><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span></button>').join('') + '<button type="button" data-free="1" class="free">' + ic('add') + 'Tambah teks bebas: “' + esc(t.value.trim()) + '”</button>';
      return;
    }
    const row = t.closest('[data-ri]'); if (!row || !t.dataset.f) return;
    const o = st.resep[+row.dataset.ri], f = t.dataset.f;
    o[f] = t.type === 'checkbox' ? t.checked : t.value;
    if (f === 'nama') {
      const m = (App.obat || []).find(x => x.nama.toLowerCase() === t.value.trim().toLowerCase());
      o.kode = m ? m.kode : ''; if (m) { o.satuan = o.satuan || m.satuan; const sat = $('[data-f="satuan"]', row); if (!sat.value) sat.value = m.satuan; }
      clearTimeout(this._rt); this._rt = setTimeout(() => { const act = document.activeElement, idx = row.dataset.ri; this.renderResep(el); const nr = $('[data-ri="' + idx + '"] [data-f="nama"]', el); if (nr && act && act.dataset && act.dataset.f === 'nama') { nr.focus(); nr.setSelectionRange(nr.value.length, nr.value.length); } }, 500);
    }
  },
  collect(el) {
    const st = el._st, n = x => ($('[name="' + x + '"]', el) || {}).value || '';
    return { id: st.sel, S: n('S').trim(), O: n('O').trim(), P: n('P').trim(), catatan: n('catatan').trim(), diagnosis: st.dx, layanan: App.boot.kasir ? Object.keys(st.layanan).map(k => ({ kode: k, qty: st.layanan[k] })) : undefined, resep: st.resep.filter(o => String(o.nama).trim()).map(o => ({ kode: o.kode || '', nama: String(o.nama).trim(), dosis: o.dosis || '', aturan: o.aturan || '', jumlah: o.jumlah, satuan: o.satuan || '', racikan: !!o.racikan })) };
  },
  async simpan(el, diam) {
    const r = await api('simpanDokter', this.collect(el));
    if (!r.success) { toast(r.message, 'err'); return false; }
    if (r.data.peringatanAlergi && r.data.peringatanAlergi.length) toast('Perhatian: ' + r.data.peringatanAlergi.length + ' obat cocok dengan riwayat alergi pasien.', 'warn', 5000);
    else if (!diam) toast(r.message);
    return true;
  },
  async klik(el, e) {
    const st = el._st, t = e.target;
    const pick = t.closest('[data-pick]'); if (pick) return this.tambahDx(el, $('[data-icdr]', el)._hits[+pick.dataset.pick]);
    if (t.closest('[data-free]')) return this.tambahDx(el, $('[data-icd]', el).value.trim(), true);
    const rm = t.closest('[data-rmdx]'); if (rm) { st.dx.splice(+rm.dataset.rmdx, 1); return this.renderDx(el); }
    const del = t.closest('[data-delrx]'); if (del) { st.resep.splice(+del.dataset.delrx, 1); return this.renderResep(el); }
    if (t.closest('[data-retry]')) return this.pilih(el, st.sel);
    const b = t.closest('[data-do]'); if (!b) return;
    const act = b.dataset.do;
    if (act === 'tambahObat') { st.resep.push({ kode: '', nama: '', dosis: '', aturan: '', jumlah: '', satuan: '', racikan: false }); this.renderResep(el); const ins = $$('[data-f="nama"]', el); ins[ins.length - 1].focus(); return; }
    if (act === 'ubahTTV') { st.editTTV = true; return this.renderTTV(el); }
    if (act === 'batalTTV') { st.editTTV = false; return this.renderTTV(el); }
    if (act === 'simpanTTV') {
      return busy(b, async () => {
        const ttv = {}; $$('[data-ttv]', el).forEach(i => { ttv[i.dataset.ttv] = i.value.trim().replace(',', '.'); });
        if (ttv.td_s === '' && ttv.nadi === '' && ttv.suhu === '') return toast('Isi minimal tekanan darah, nadi, atau suhu.', 'warn');
        const r = await api('simpanTTV', { id: st.sel, hanyaTTV: true, ttv });
        if (!r.success) return toast(r.message, 'err');
        st.data.pem.ttv = r.data.ttv; st.data.pem.perawat = App.user.username; st.data.pem.waktuTTV = new Date().toISOString().slice(0, 10) + ' ' + pad2(new Date().getHours()) + ':' + pad2(new Date().getMinutes());
        st.editTTV = false; this.renderTTV(el);
        const O = $('[name="O"]', el); if (O && O.value.indexOf('TTV:') < 0 && deTtv(r.data.ttv)) O.value = 'TTV: ' + deTtv(r.data.ttv) + '\n' + O.value;
        toast(r.message); clearDataCache();
      });
    }
    if (act === 'arsip') return this.arsip(el);
    if (act === 'cetak') return this.menuCetak(el);
    if (act === 'pdflab') return cetakDokumen(b, { jenis: 'hasil_lab', id_order: b.dataset.id });
    await busy(b, async () => {
      if (act === 'panggil') { const r = await api('panggil', { id: st.sel }); return r.success ? toast('Nomor ' + r.data.no + ' dipanggil ulang.') : toast(r.message, 'err'); }
      if (!(await this.simpan(el, act !== 'simpan'))) return;
      if (act === 'simpan') { clearDataCache(); return; }
      if (act === 'lab') {
        const panel = $$('[data-panel]:checked', el).map(x => x.dataset.panel);
        if (!panel.length) return toast('Pilih minimal satu pemeriksaan laboratorium.', 'warn');
        const r = await api('orderLab', { id: st.sel, panel: panel, cito: $('[name="cito"]', el).checked, catatan: $('[name="catlab"]', el).value.trim() });
        if (!r.success) return toast(r.message, 'err');
        toast(r.message); clearDataCache(); this.load(el, true, true); return this.pilih(el, st.sel);
      }
      if (act === 'selesai') {
        const r = await api('selesaiDokter', { id: st.sel });
        if (!r.success) return toast(r.message, 'err');
        toast(r.message); clearDataCache(); clearTimeout(this._rt); st.sel = ''; st.data = null;
        $('[data-detail]', el).innerHTML = emptyBox('task_alt', 'Kunjungan selesai', r.data.ke === 'Kasir' ? 'Pasien diarahkan ke Kasir.' : r.data.ke === 'Farmasi' ? 'Resep diteruskan ke Farmasi.' : 'Pilih pasien berikutnya.');
        this.load(el, true, true);
      }
    });
  },
  menuCetak(el) {
    const st = el._st, k = st.data.kunjungan;
    modal({ title: 'Cetak Surat / Resep', body:
      '<div class="menu-list"><button class="menu-i" data-m="resep">' + ic('medication') + '<span><b>Resep</b><small>Cetak resep kunjungan ini (simpan dulu bila baru diubah)</small></span></button>' +
      '<button class="menu-i" data-m="sakit">' + ic('sick') + '<span><b>Surat Keterangan Sakit</b><small>Istirahat sekian hari</small></span></button>' +
      '<button class="menu-i" data-m="rujuk">' + ic('local_hospital') + '<span><b>Surat Rujukan</b><small>Rujuk ke fasilitas / spesialis lain</small></span></button></div>',
      onOpen: m => m.addEventListener('click', e => {
        const b = e.target.closest('[data-m]'); if (!b) return; const j = b.dataset.m; closeModal();
        if (j === 'resep') return cetakDokumen(b, { jenis: 'resep', id_kunjungan: k.id });
        if (j === 'sakit') return modal({ title: 'Surat Keterangan Sakit', body: '<div class="field"><label>Lama istirahat (hari)</label><input type="number" name="lama" min="1" max="30" value="2"></div><div class="field"><label>Mulai tanggal</label><input type="date" name="mulai" value="' + todayStr() + '"></div>', actions: [{ label: 'Batal' }, { label: 'Buat PDF', cls: 'btn-primary', icon: 'print', close: false, onClick: async (m2, btn) => { await cetakDokumen(btn, { jenis: 'surat_sakit', id_kunjungan: k.id, lama: $('[name="lama"]', m2).value, mulai: $('[name="mulai"]', m2).value }); closeModal(); } }] });
        return modal({ title: 'Surat Rujukan', body: '<div class="field"><label>Tujuan rujukan <b class="req">*</b></label><input name="tujuan" placeholder="Contoh: dr. Spesialis Penyakit Dalam / RSUD …"></div><div class="field"><label>Alasan rujukan</label><textarea name="alasan" rows="2"></textarea></div><div class="field"><label>Terapi yang sudah diberikan</label><textarea name="terapi" rows="2"></textarea></div>', actions: [{ label: 'Batal' }, { label: 'Buat PDF', cls: 'btn-primary', icon: 'print', close: false, onClick: async (m2, btn) => { const tj = $('[name="tujuan"]', m2).value.trim(); if (!tj) { toast('Tujuan rujukan wajib diisi.', 'warn'); return false; } await cetakDokumen(btn, { jenis: 'surat_rujukan', id_kunjungan: k.id, tujuan: tj, alasan: $('[name="alasan"]', m2).value, terapi: $('[name="terapi"]', m2).value }); closeModal(); } }] });
      }) });
  },
  async arsip(el) {
    const p = el._st.data.pasien, m = modal({ title: 'Arsip Rekam Medis — ' + p.nama, wide: true, body: skeleton(3), focus: false });
    const r = await api('riwayatLengkap', { no_rm: p.no_rm });
    $('.modal-b', m).innerHTML = r.success ? (r.data.riwayat.length ? '<div class="tl-col">' + r.data.riwayat.map(riwayatKartu).join('') + '</div>' : emptyBox('history', 'Belum ada riwayat kunjungan')) : retryBox(r.message);
  }
});
function deTtv(t) {
  const a = [];
  if (t.td_s !== '' && t.td_s != null) a.push('TD ' + t.td_s + '/' + t.td_d + ' mmHg');
  if (t.nadi !== '' && t.nadi != null) a.push('Nadi ' + t.nadi + 'x/mnt');
  if (t.suhu !== '' && t.suhu != null) a.push('Suhu ' + t.suhu + '°C');
  if (t.spo2 !== '' && t.spo2 != null) a.push('SpO2 ' + t.spo2 + '%');
  if (t.rr !== '' && t.rr != null) a.push('RR ' + t.rr + 'x/mnt');
  return a.join(', ');
}

/* ============================================================
   LABORATORIUM
   ============================================================ */
function labFlag(p, v) {
  v = String(v == null ? '' : v).trim();
  if (!v) return '';
  if (p.opsi && p.opsi.length) return v.toLowerCase() === String(p.normalTeks || '').toLowerCase() ? 'Normal' : 'Abnormal';
  const n = Number(v.replace(',', '.'));
  if (isNaN(n)) return '';
  if (p.min !== '' && p.min != null && n < p.min) return 'Rendah';
  if (p.maks !== '' && p.maks != null && n > p.maks) return 'Tinggi';
  return 'Normal';
}
registerPage('lab', {
  title: 'Laboratorium', icon: 'biotech', roles: ['LAB'],
  template() {
    return '<div class="page-h"><div><h1>Laboratorium Klinis & Validasi</h1><p>Terima sampel, input hasil per parameter, validasi, lalu hasil otomatis tampil di dokter.</p></div><button class="btn btn-ghost" data-refresh>' + ic('refresh') + 'Segarkan</button></div>' +
      '<div class="kpis" data-kpis>' + skeleton(4) + '</div>' +
      '<div class="split"><aside class="roster card"><div class="seg" data-seg><button class="on" data-f="">Semua</button><button data-f="Menunggu Sampel">Menunggu</button><button data-f="Diproses">Diproses</button><button data-f="Tervalidasi">Valid</button></div>' +
      '<label class="search">' + ic('search') + '<input type="search" data-q placeholder="Cari RM / nama / order" aria-label="Cari"></label><div data-list>' + skeleton(3) + '</div></aside>' +
      '<div class="detail" data-detail>' + emptyBox('touch_app', 'Pilih order dari worklist', 'Order dari dokter akan muncul di sini.') + '</div></div>';
  },
  init(el) {
    el._st = { rows: [], f: '', sel: '', d: null };
    $('[data-refresh]', el).addEventListener('click', () => this.load(el, true));
    $('[data-q]', el).addEventListener('input', debounce(() => this.renderList(el), 200));
    $('[data-seg]', el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; el._st.f = b.dataset.f; $$('[data-seg] button', el).forEach(x => x.classList.toggle('on', x === b)); this.renderList(el); });
    $('[data-list]', el).addEventListener('click', e => { const b = e.target.closest('.ord-rq'); if (b) this.pilih(el, b.dataset.id); });
    const det = $('[data-detail]', el);
    det.addEventListener('input', e => { if (e.target.matches('[data-pid]')) this.flags(el, e.target); });
    det.addEventListener('click', e => this.aksi(el, e));
  },
  show(el, param) { this.load(el, false); Poll.set('lab', () => this.load(el, true, true), 15000, 60000); if (param && param !== el._st.sel) this.pilih(el, param); },
  async load(el, force, silent) {
    await swr('lab:list', 'labList', {}, d => { el._st.rows = d.rows; el._st.stat = d.stat; this.renderList(el); }, { fresh: 15000, force, silent, onError: r => { $('[data-list]', el).innerHTML = retryBox(r.message); } });
  },
  renderList(el) {
    const st = el._st, q = ($('[data-q]', el).value || '').toLowerCase(), s = st.stat || { total: 0, menunggu: 0, diproses: 0, valid: 0 };
    $('[data-kpis]', el).innerHTML = kpiTile('Order Lab', s.total, 'Worklist aktif', 'science', 'teal') + kpiTile('Menunggu Sampel', s.menunggu, 'Perlu flebotomi', 'hourglass_top', 'amber') + kpiTile('Sedang Diproses', s.diproses, 'Input analit', 'autorenew', 'cyan') + kpiTile('Tervalidasi', s.valid, 'Terkirim ke dokter', 'verified', 'green');
    const rows = (st.rows || []).filter(r => (!st.f || r.status === st.f) && (!q || (r.nama + r.rm + r.id + r.no).toLowerCase().indexOf(q) > -1));
    $('[data-list]', el).innerHTML = rows.length ? rows.map(r => '<button class="rq ord-rq acc-' + (r.cito ? 'rose' : r.status === 'Tervalidasi' ? 'emerald' : r.status === 'Diproses' ? 'teal' : 'amber') + (r.id === st.sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '"><span class="rq-no sm">' + esc(r.no || '—') + '</span><span class="rq-main"><b>' + esc(r.nama) + '</b><small>' + esc(r.rm) + ' • ' + esc(umurTeks(r.tgl_lahir)) + ' (' + esc(r.jk) + ')</small><small>' + esc(r.panel.join(' + ')) + '</small><span class="rq-tags">' + badge(r.status, r.status === 'Tervalidasi' ? 'ok' : r.status === 'Diproses' ? 'info' : 'warn') + (r.cito ? badge('CITO', 'err', 'bolt') : '') + '<small>' + esc(r.id) + '</small></span><small>Pengirim: ' + esc(r.pengirim) + '</small></span><span class="rq-time">' + esc(fmtJam(r.waktu)) + '</span></button>').join('') : emptyBox('science', 'Tidak ada order', 'Order dari dokter akan muncul di sini.');
  },
  async pilih(el, id) {
    const st = el._st; st.sel = id; this.renderList(el);
    const box = $('[data-detail]', el); box.innerHTML = skeleton(4);
    const r = await api('labDetail', { id });
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    st.d = r.data; this.renderDetail(el);
  },
  renderDetail(el) {
    const d = el._st.d, o = d.order, p = d.pasien, ro = o.status === 'Tervalidasi', belumSampel = o.status === 'Menunggu Sampel';
    const dx = d.diagnosis && d.diagnosis.length ? d.diagnosis.map(x => x.nama).join(', ') : '';
    $('[data-detail]', el).innerHTML =
      '<section class="card pasien-h"><div class="av lg">' + esc(inisial(p.nama)) + '</div><div class="grow"><h2>' + esc(p.nama) + ' ' + badge(p.no_rm, 'mut') + ' ' + badge(o.status, ro ? 'ok' : belumSampel ? 'warn' : 'info') + (o.cito ? ' ' + badge('CITO', 'err', 'bolt') : '') + '</h2>' +
      '<p>' + esc(umurTeks(p.tgl_lahir)) + ' • ' + esc(jkTeks(p.jk)) + ' • Order <b>' + esc(o.id) + '</b> • ' + esc(o.panel.join(' + ')) + '</p><p class="muted">Pengirim: ' + esc(o.pengirim) + ' • Order masuk ' + esc(fmtJam(o.waktu)) + (o.waktuSampel ? ' • Sampel ' + esc(fmtJam(o.waktuSampel)) : '') + '</p></div></section>' +
      ((d.klinis || o.catatan) ? '<div class="alert alert-warn">' + ic('info') + '<div><b>Keterangan klinis</b><span>' + esc([d.klinis, dx && 'Dx: ' + dx, o.catatan].filter(Boolean).join(' • ')) + '</span></div></div>' : '') +
      (belumSampel ? '<div class="alert alert-ok">' + ic('vaccines') + '<div><b>Menunggu sampel</b><span>Klik “Terima Sampel” setelah pengambilan sampel selesai untuk mulai memasukkan hasil.</span></div></div>' : '') +
      '<section class="card"><div class="table-wrap"><table class="tbl lab"><thead><tr><th>Pemeriksaan / Analit</th><th>Hasil Uji</th><th>Satuan</th><th>Nilai Rujukan</th><th>Flag</th></tr></thead><tbody>' +
      d.params.map((p, i) => '<tr data-row="' + i + '"><td><b>' + esc(p.parameter) + '</b></td><td>' + (p.opsi && p.opsi.length ? '<select data-pid="' + i + '"' + (ro || belumSampel ? ' disabled' : '') + '><option value="">— pilih —</option>' + p.opsi.map(x => '<option' + (x === p.hasil ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>' : '<input data-pid="' + i + '" inputmode="decimal" value="' + esc(p.hasil) + '"' + (ro || belumSampel ? ' disabled' : '') + ' aria-label="Hasil ' + esc(p.parameter) + '">') + '</td><td>' + esc(p.satuan || '') + '</td><td>' + esc(p.rujukan) + '</td><td data-flag="' + i + '">' + (p.flag ? badge(p.flag, flagKind(p.flag)) : '') + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="field"><label>Catatan / interpretasi petugas lab</label><textarea name="catlab" rows="3"' + (ro ? ' disabled' : '') + '>' + esc(o.catatanLab || '') + '</textarea></div></section>' +
      '<div class="sticky-bar"><div class="who">' + ic('verified_user') + '<span><b>' + esc(App.user.nama) + '</b><small>Analis penanggung jawab</small></span></div><div class="acts">' +
      (belumSampel ? '<button class="btn btn-amber" data-do="terima">' + ic('vaccines') + 'Terima Sampel</button>' : '') +
      (ro ? '<button class="btn btn-ghost" data-do="pdf">' + ic('print') + 'Cetak PDF Hasil</button>' : '<button class="btn btn-ghost" data-do="draf"' + (belumSampel ? ' disabled' : '') + '>' + ic('save') + 'Simpan Draf</button><button class="btn btn-primary" data-do="valid"' + (belumSampel ? ' disabled' : '') + '>' + ic('verified') + 'Validasi & Kirim ke Dokter</button>') + '</div></div>';
  },
  flags(el, inp) {
    const p = el._st.d.params[+inp.dataset.pid], f = labFlag(p, inp.value);
    $('[data-flag="' + inp.dataset.pid + '"]', el).innerHTML = f ? badge(f, flagKind(f)) : '';
    inp.closest('tr').classList.toggle('abn', !!f && f !== 'Normal');
  },
  async aksi(el, e) {
    if (e.target.closest('[data-retry]')) return this.pilih(el, el._st.sel);
    const b = e.target.closest('[data-do]'); if (!b) return;
    const st = el._st, act = b.dataset.do, id = st.sel;
    if (act === 'pdf') return cetakDokumen(b, { jenis: 'hasil_lab', id_order: id });
    await busy(b, async () => {
      if (act === 'terima') { const r = await api('labTerima', { id }); if (!r.success) return toast(r.message, 'err'); toast(r.message); clearDataCache(); this.load(el, true, true); return this.pilih(el, id); }
      const nilai = {};
      st.d.params.forEach((p, i) => { const inp = $('[data-pid="' + i + '"]', el); if (inp && p.id) nilai[p.id] = inp.value.trim(); });
      const r = await api('labSimpan', { id, nilai, catatan: $('[name="catlab"]', el).value.trim(), validasi: act === 'valid' });
      if (!r.success) { toast(r.message, 'err'); this.pilih(el, id); return; }
      toast(r.message); clearDataCache(); this.load(el, true, true); this.pilih(el, id);
    });
  }
});

/* ============================================================
   FARMASI & STOK OBAT
   ============================================================ */
const STATUS_RESEP = { Menunggu: ['warn', 'Menunggu Telaah'], Diracik: ['info', 'Sedang Diracik'], Siap: ['ok', 'Siap Diserahkan'], Diserahkan: ['mut', 'Selesai'] };
registerPage('farmasi', {
  title: 'Farmasi & Resep', icon: 'local_pharmacy', roles: ['FARMASI'],
  template() {
    return '<div class="page-h"><div><h1>Farmasi & Dispensing Obat</h1><p>Telaah resep, racik, verifikasi “5 Benar”, serahkan obat, dan kelola stok.</p></div><div class="acts"><div class="seg" data-tabs><button class="on" data-t="resep">Resep</button><button data-t="stok">Stok Obat</button></div><button class="btn btn-ghost" data-refresh>' + ic('refresh') + 'Segarkan</button></div></div>' +
      '<div data-pane="resep"><div class="kpis" data-kpis>' + skeleton(4) + '</div>' +
      '<div class="split"><aside class="roster card"><label class="search">' + ic('search') + '<input type="search" data-q placeholder="Cari resep / RM / nama" aria-label="Cari"></label><div data-list>' + skeleton(3) + '</div></aside>' +
      '<div class="detail" data-detail>' + emptyBox('touch_app', 'Pilih resep dari daftar', 'Resep tampil setelah dokter menyelesaikan kunjungan.') + '</div></div></div>' +
      '<div data-pane="stok" hidden><section class="card"><div class="card-h">' + ic('inventory_2') + '<div><h2>Stok & Gudang Farmasi</h2><p>Stok berkurang otomatis saat obat diserahkan</p></div><button class="btn btn-primary" data-add>' + ic('add') + 'Tambah Obat</button></div>' +
      '<label class="search">' + ic('search') + '<input type="search" data-qs placeholder="Cari nama obat / kategori" aria-label="Cari obat"></label><div class="table-wrap" data-stok>' + skeleton(3) + '</div></section></div>';
  },
  init(el) {
    el._st = { rows: [], sel: '', d: null, tab: 'resep', cek: {} };
    $('[data-refresh]', el).addEventListener('click', () => { this.load(el, true); if (el._st.tab === 'stok') this.loadStok(el, true); });
    $('[data-q]', el).addEventListener('input', debounce(() => this.renderList(el), 200));
    $('[data-qs]', el).addEventListener('input', debounce(() => this.renderStok(el), 200));
    $('[data-tabs]', el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; el._st.tab = b.dataset.t; $$('[data-tabs] button', el).forEach(x => x.classList.toggle('on', x === b)); $$('[data-pane]', el).forEach(p => { p.hidden = p.dataset.pane !== b.dataset.t; }); if (b.dataset.t === 'stok') this.loadStok(el, false); });
    $('[data-list]', el).addEventListener('click', e => { const b = e.target.closest('.rq'); if (b) this.pilih(el, b.dataset.id); });
    $('[data-detail]', el).addEventListener('click', e => this.aksi(el, e));
    $('[data-stok]', el).addEventListener('click', e => this.aksiStok(el, e));
    $('[data-add]', el).addEventListener('click', () => this.formObat(el, null));
  },
  show(el) { this.load(el, false); Poll.set('farmasi', () => { if (el._st.tab === 'resep') return this.load(el, true, true); }, 15000, 60000); },
  async load(el, force, silent) {
    await swr('farmasi:list', 'farmasiList', {}, d => { el._st.rows = d.rows; el._st.stat = d.stat; el._st.kritis = d.stokKritis; this.renderList(el); }, { fresh: 15000, force, silent, onError: r => { $('[data-list]', el).innerHTML = retryBox(r.message); } });
  },
  renderList(el) {
    const st = el._st, s = st.stat || { hariIni: 0, menunggu: 0, diracik: 0, siap: 0 }, q = ($('[data-q]', el).value || '').toLowerCase();
    $('[data-kpis]', el).innerHTML = kpiTile('Resep Hari Ini', s.hariIni, 'Termasuk yang selesai', 'receipt_long', 'teal') + kpiTile('Menunggu Telaah', s.menunggu, 'Resep baru', 'hourglass_top', 'amber') + kpiTile('Sedang Diracik', s.diracik, 'Dalam proses', 'science', 'cyan') + kpiTile('Siap Diserahkan', s.siap, 'Sudah dipanggil di layar', 'check_circle', 'green') + kpiTile('Stok Kritis', st.kritis || 0, 'Di bawah batas minimum', 'warning', 'rose');
    const rows = (st.rows || []).filter(r => !q || (r.nama + r.rm + r.id + r.no).toLowerCase().indexOf(q) > -1);
    $('[data-list]', el).innerHTML = rows.length ? rows.map(r => { const sb = STATUS_RESEP[r.status] || ['mut', r.status]; return '<button class="rq acc-' + (r.status === 'Diserahkan' ? 'emerald' : r.status === 'Siap' ? 'teal' : r.status === 'Diracik' ? 'teal' : 'amber') + (r.id === st.sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '"><span class="rq-no">' + esc(r.no || '—') + '</span><span class="rq-main"><b>' + esc(r.nama) + '</b><small>' + esc(r.rm) + ' • ' + esc(umurTeks(r.tgl_lahir)) + ' • ' + esc(r.penjamin || '') + '</small><span class="rq-tags">' + badge(sb[1], sb[0]) + (r.racik ? badge('Racikan', 'ai') : '') + '</span><small>' + esc(r.dokter) + ' • ' + r.jumlahItem + ' item obat</small>' + (r.alergi ? '<span class="rq-tags">' + alergiChip(r.alergi) + '</span>' : '') + '</span><span class="rq-time">' + esc(fmtJam(r.waktu)) + '</span></button>'; }).join('') : emptyBox('medication', 'Belum ada resep masuk', 'Resep dari dokter akan muncul di sini.');
  },
  async pilih(el, id) {
    const st = el._st; st.sel = id; st.cek = {}; this.renderList(el);
    const box = $('[data-detail]', el); box.innerHTML = skeleton(4);
    const r = await api('farmasiDetail', { id });
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    st.d = r.data; this.renderDetail(el);
  },
  renderDetail(el) {
    const d = el._st.d, p = d.pasien, rs = d.resep, done = rs.status === 'Diserahkan', t = d.ttv || {};
    const sb = STATUS_RESEP[rs.status] || ['mut', rs.status];
    $('[data-detail]', el).innerHTML =
      '<section class="card pasien-h"><div class="av lg">' + esc(inisial(p.nama)) + '</div><div class="grow"><h2>' + esc(p.nama) + ' ' + badge(d.no, 'ai') + ' ' + badge(sb[1], sb[0]) + '</h2><p>' + esc(umurTeks(p.tgl_lahir)) + ' • ' + esc(jkTeks(p.jk)) + ' • RM <b>' + esc(p.no_rm) + '</b> • Resep <b>' + esc(rs.id) + '</b> • ' + esc(p.penjamin || '') + '</p>' +
      '<p class="muted">Dokter: ' + esc(rs.dokter) + ' • Dx: ' + esc(d.diagnosis.map(x => (x.kode ? x.kode + ' ' : '') + x.nama).join('; ') || '—') + (deTtv(t) ? ' • ' + esc(deTtv(t)) : '') + '</p></div></section>' +
      (p.alergi ? '<div class="alert alert-err">' + ic('warning') + '<div><b>Peringatan alergi pasien tercatat</b><span>' + esc(p.alergi) + (d.peringatanAlergi.length ? ' — <b>' + d.peringatanAlergi.map(x => esc(x.obat)).join(', ') + '</b> cocok dengan riwayat alergi. Konfirmasi ke dokter sebelum menyerahkan.' : ' — tidak ada obat resep yang cocok.') + '</span></div></div>' : '') +
      '<section class="card"><div class="card-h">' + ic('medication') + '<div><h2>Daftar Obat (' + d.items.length + ' item)</h2></div></div>' +
      d.items.map((o, i) => { const kurang = o.stok != null && o.stok < o.jumlah; return '<div class="rxv' + (kurang ? ' rx-warn' : '') + '"><label class="chk big"><input type="checkbox" data-cek="' + i + '"' + (done ? ' checked disabled' : '') + '> <span><b>' + esc(o.nama) + '</b> ' + (o.racikan ? badge('Racikan', 'ai') : badge('Non-racik', 'mut')) + '<small>' + esc(o.dosis) + ' • ' + esc(o.aturan) + '</small></span></label>' +
        '<div class="rxv-g"><div><small>Jumlah</small><b>' + esc(o.jumlah) + ' ' + esc(o.satuan) + '</b></div><div><small>Stok</small><b class="' + (kurang ? 'txt-err' : '') + '">' + (o.stok != null ? esc(o.stok) + ' ' + esc(o.satuanObat) : 'Di luar master') + '</b></div><div><small>Batch</small><b>' + esc(o.batch || '—') + '</b></div><div><small>Kedaluwarsa</small><b>' + esc(o.exp ? fmtTgl(o.exp) : '—') + '</b></div></div>' + (kurang ? '<div class="rx-al">' + ic('error') + 'Stok tidak mencukupi untuk resep ini.</div>' : '') + '</div>'; }).join('') + '</section>' +
      (done ? '' : '<section class="card"><div class="card-h">' + ic('shield') + '<div><h2>Verifikasi 5 Benar Sebelum Penyerahan</h2></div></div><div class="five">' +
        [['pasien', 'Benar Pasien', 'Nama & No. RM sesuai'], ['obat', 'Benar Obat', 'Nama obat sesuai resep'], ['dosis', 'Benar Dosis', 'Dosis & jumlah sesuai'], ['waktu', 'Benar Waktu', 'Aturan pakai jelas'], ['rute', 'Benar Rute', 'Cara pemberian sesuai']].map(x => '<label class="five-i"><input type="checkbox" data-v="' + x[0] + '"><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></label>').join('') + '</div>' +
        '<div class="field"><label>Catatan konseling & edukasi pasien (PIO)</label><textarea name="pio" rows="3" placeholder="Contoh: antibiotik dihabiskan sesuai aturan; hindari makanan pencetus alergi…">' + esc(rs.catatanPIO || '') + '</textarea></div></section>') +
      '<div class="sticky-bar"><div class="who">' + ic('badge') + '<span><b>' + esc(App.user.nama) + '</b><small>Apoteker • ' + esc(d.no) + '</small></span></div><div class="acts">' +
      '<button class="btn btn-ghost" data-do="cetak">' + ic('print') + 'Cetak Resep</button>' +
      (done ? '' : '<button class="btn btn-ghost" data-do="racik"' + (rs.status !== 'Menunggu' ? ' disabled' : '') + '>' + ic('science') + 'Mulai Racik</button><button class="btn btn-amber" data-do="siap"' + (rs.status === 'Siap' ? '' : '') + '>' + ic('volume_up') + (rs.status === 'Siap' ? 'Panggil Ulang' : 'Siap & Panggil') + '</button><button class="btn btn-primary" data-do="serah">' + ic('task_alt') + 'Selesaikan & Serahkan Obat</button>') + '</div></div>';
  },
  async aksi(el, e) {
    if (e.target.closest('[data-retry]')) return this.pilih(el, el._st.sel);
    const b = e.target.closest('[data-do]'); if (!b) return;
    const st = el._st, act = b.dataset.do, id = st.sel;
    if (act === 'cetak') return cetakDokumen(b, { jenis: 'resep', id_kunjungan: st.d.resep.idk });
    await busy(b, async () => {
      if (act === 'racik' || act === 'siap') {
        const r = await api('farmasiStatus', { id, status: act === 'siap' ? 'Siap' : 'Diracik' });
        if (!r.success) return toast(r.message, 'err');
        toast(r.message); clearDataCache(); this.load(el, true, true); return this.pilih(el, id);
      }
      if (act === 'serah') {
        const v = {}; $$('[data-v]', el).forEach(c => { v[c.dataset.v] = c.checked; });
        if (!Object.values(v).every(Boolean)) return toast('Lengkapi verifikasi “5 Benar” dulu.', 'warn');
        const kurang = $$('[data-cek]', el).some(c => !c.checked);
        if (kurang && !(await confirmDlg('Belum semua obat ditandai siap/terambil. Tetap serahkan?'))) return;
        const r = await api('farmasiSerah', { id, verif: v, catatanPIO: ($('[name="pio"]', el) || {}).value || '' });
        if (!r.success) return toast(r.message, 'err');
        toast(r.message); clearDataCache(); st.sel = ''; st.d = null; $('[data-detail]', el).innerHTML = emptyBox('task_alt', 'Obat telah diserahkan', 'Kunjungan selesai. Pilih resep berikutnya.'); this.load(el, true, true);
      }
    });
  },
  /* ----- stok obat ----- */
  async loadStok(el, force) { await swr('obat', 'obatList', {}, d => { App.obat = d; this.renderStok(el); }, { fresh: 30000, force, onError: r => { $('[data-stok]', el).innerHTML = retryBox(r.message); } }); },
  renderStok(el) {
    const q = ($('[data-qs]', el).value || '').toLowerCase(), t = todayStr(), batas = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
    const rows = (App.obat || []).filter(o => !q || (o.nama + o.kategori).toLowerCase().indexOf(q) > -1);
    $('[data-stok]', el).innerHTML = rows.length ? '<table class="tbl"><thead><tr><th>Nama Obat</th><th>Kategori</th><th>Batch</th><th class="r">Stok</th><th class="r">Batas Min</th><th>Kedaluwarsa</th><th>Status</th><th class="r">Aksi</th></tr></thead><tbody>' + rows.map(o => {
      const kritis = o.stok <= o.batasMin, tipis = !kritis && o.stok <= o.batasMin * 1.5, ed = o.exp && o.exp <= batas;
      return '<tr><td><b>' + esc(o.nama) + '</b><small>' + esc(o.kode) + ' • ' + esc(rupiah(o.harga)) + '</small></td><td>' + badge(o.kategori || '—', 'info') + '</td><td class="mono">' + esc(o.batch || '—') + '</td><td class="r"><b class="' + (kritis ? 'txt-err' : '') + '">' + nf(o.stok) + '</b> ' + esc(o.satuan) + '</td><td class="r">' + nf(o.batasMin) + '</td><td>' + esc(o.exp ? fmtTgl(o.exp) : '—') + (o.exp && o.exp < t ? ' ' + badge('Lewat', 'err') : '') + '</td><td>' + (kritis ? badge('Kritis', 'err', 'warning') : tipis ? badge('Menipis', 'warn') : badge('Aman', 'ok')) + (ed ? ' ' + badge('ED dekat', 'warn') : '') + '</td><td class="r"><div class="acts"><button class="icon-btn" data-edit="' + esc(o.kode) + '" aria-label="Ubah ' + esc(o.nama) + '">' + ic('edit') + '</button><button class="icon-btn" data-hapus="' + esc(o.kode) + '" aria-label="Hapus ' + esc(o.nama) + '">' + ic('delete') + '</button></div></td></tr>';
    }).join('') + '</tbody></table>' : emptyBox('inventory_2', 'Belum ada data obat');
  },
  aksiStok(el, e) {
    const ed = e.target.closest('[data-edit]'), hp = e.target.closest('[data-hapus]');
    if (ed) return this.formObat(el, (App.obat || []).find(o => o.kode === ed.dataset.edit));
    if (hp) { const o = (App.obat || []).find(x => x.kode === hp.dataset.hapus); confirmDlg('Hapus “' + o.nama + '” dari master obat?', 'Hapus', true).then(async ok => { if (!ok) return; const r = await api('obatHapus', { kode: o.kode }); if (!r.success) return toast(r.message, 'err'); toast(r.message); clearDataCache(); this.loadStok(el, true); }); }
  },
  formObat(el, o) {
    o = o || { kode: '', nama: '', kategori: '', satuan: 'tablet', stok: 0, batasMin: 0, batch: '', exp: '', harga: 0 };
    const f = (n, l, v, type, extra) => '<div class="field"><label>' + l + '</label><input name="' + n + '" type="' + (type || 'text') + '" value="' + esc(v) + '" ' + (extra || '') + '></div>';
    modal({ title: o.kode ? 'Ubah Obat' : 'Tambah Obat', body: '<div class="form-grid">' + f('nama', 'Nama obat *', o.nama, 'text', 'class="span2"') + f('kategori', 'Kategori', o.kategori) + f('satuan', 'Satuan', o.satuan) + f('stok', 'Stok', o.stok, 'number', 'min="0"') + f('batasMin', 'Batas minimum', o.batasMin, 'number', 'min="0"') + f('batch', 'Batch', o.batch) + f('exp', 'Kedaluwarsa', o.exp, 'date') + f('harga', 'Harga satuan (Rp)', o.harga, 'number', 'min="0"') + '</div>',
      actions: [{ label: 'Batal' }, { label: 'Simpan', cls: 'btn-primary', icon: 'save', close: false, onClick: async m => {
        const g = n => $('[name="' + n + '"]', m).value; if (!g('nama').trim()) { toast('Nama obat wajib diisi.', 'warn'); return false; }
        const r = await api('obatSimpan', { kode: o.kode, nama: g('nama'), kategori: g('kategori'), satuan: g('satuan'), stok: g('stok'), batasMin: g('batasMin'), batch: g('batch'), exp: g('exp'), harga: g('harga') });
        if (!r.success) { toast(r.message, 'err'); return false; } toast(r.message); closeModal(); clearDataCache(); this.loadStok(el, true); } }] });
  }
});
