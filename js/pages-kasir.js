'use strict';
/* ============================================================
   Halaman: Kasir & Pembayaran
   Alur: Dokter/Bidan -> Kasir -> Farmasi. Pasien BPJS melewati kasir (ditanggung).
   Tab: Tagihan · Piutang · Laporan & Tutup Kas
   ============================================================ */
const METODE_LABEL = { TUNAI: 'Tunai', TRANSFER: 'Transfer', QRIS: 'QRIS', DEBIT: 'Debit / EDC' };
const STATUS_TAGIHAN = { BELUM: ['warn', 'Belum dibayar'], LUNAS: ['ok', 'Lunas'], PIUTANG: ['ai', 'Piutang'], DITANGGUNG: ['info', 'Ditanggung BPJS'], BATAL: ['mut', 'Batal'] };
const JENIS_ITEM = { KONSULTASI: 'Konsultasi', TINDAKAN: 'Tindakan', LAB: 'Lab', OBAT: 'Obat', ADMIN: 'Administrasi', LAIN: 'Lain-lain' };
function angka(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }
function formatUang(inp) { const n = angka(inp.value); inp.value = n ? n.toLocaleString('id-ID') : ''; }

registerPage('kasir', {
  title: 'Kasir & Pembayaran', icon: 'point_of_sale', roles: ['KASIR', 'LOKET'],
  template() {
    return '<div class="page-h"><div><h1>Kasir & Pembayaran</h1><p>Tagihan dihitung otomatis dari konsultasi, tindakan, lab, dan obat. Pasien BPJS langsung ke farmasi; pasien umum dan asuransi lain membayar di sini.</p></div>' +
      '<div class="acts"><div class="seg" data-tabs><button class="on" data-t="tagihan">Tagihan</button><button data-t="piutang">Piutang</button><button data-t="laporan">Laporan & Tutup Kas</button></div><button class="btn btn-ghost" data-refresh>' + ic('refresh') + 'Segarkan</button></div></div>' +
      '<div data-pane="tagihan"><div class="kpis" data-kpis>' + skeleton(4) + '</div>' +
      '<div class="split"><aside class="roster card"><label class="search">' + ic('search') + '<input type="search" data-q placeholder="Cari nomor / nama / RM" aria-label="Cari"></label><div data-list>' + skeleton(3) + '</div></aside>' +
      '<div class="detail" data-detail>' + emptyBox('touch_app', 'Pilih tagihan dari daftar', 'Pasien yang selesai diperiksa dokter/bidan (non-BPJS) muncul di sini.') + '</div></div></div>' +
      '<div data-pane="piutang" hidden><section class="card"><div class="card-h">' + ic('receipt_long') + '<div><h2>Piutang ke Penjamin</h2><p>Tagihan asuransi/perusahaan yang belum dibayar penjamin</p></div></div><div class="table-wrap" data-piutang>' + skeleton(2) + '</div></section></div>' +
      '<div data-pane="laporan" hidden><div class="acts"><div class="seg" data-range><button class="on" data-r="hari">Hari Ini</button><button data-r="7">7 Hari</button><button data-r="bulan">Bulan Ini</button><button data-r="kustom">Kustom</button></div>' +
      '<button class="btn btn-primary" data-export>' + ic('download') + 'Unduh Excel (.xlsx)</button></div><div class="custom-r" data-custom hidden><div class="field"><label>Dari</label><input type="date" name="from"></div><div class="field"><label>Sampai</label><input type="date" name="to"></div><button class="btn btn-ghost" data-apply>Terapkan</button></div>' +
      '<div class="kpis" data-lkpis>' + skeleton(4) + '</div><div class="grid-2"><section class="card"><div class="card-h">' + ic('payments') + '<div><h2>Pendapatan per Metode & Poli</h2></div></div><div data-lbars>' + skeleton(2) + '</div></section>' +
      '<section class="card"><div class="card-h">' + ic('lock') + '<div><h2>Tutup Kas</h2><p>Hitung uang tunai di laci, lalu tutup kas shift Anda</p></div></div><div data-kas>' + skeleton(2) + '</div></section></div></div>';
  },
  init(el) {
    const st = el._st = { rows: [], stat: null, sel: '', d: null, metode: 'TUNAI', tab: 'tagihan', lap: null };
    $('[data-refresh]', el).addEventListener('click', () => { if (st.tab === 'tagihan') this.load(el, true); else if (st.tab === 'piutang') this.loadPiutang(el); else this.loadLaporan(el); });
    $('[data-q]', el).addEventListener('input', debounce(() => this.renderList(el), 200));
    $('[data-tabs]', el).addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; st.tab = b.dataset.t;
      $$('[data-tabs] button', el).forEach(x => x.classList.toggle('on', x === b)); $$('[data-pane]', el).forEach(p => { p.hidden = p.dataset.pane !== b.dataset.t; });
      if (b.dataset.t === 'piutang') this.loadPiutang(el); if (b.dataset.t === 'laporan') this.loadLaporan(el);
    });
    $('[data-list]', el).addEventListener('click', e => { const b = e.target.closest('.rq'); if (b) this.pilih(el, b.dataset.id); });
    const det = $('[data-detail]', el);
    det.addEventListener('click', e => this.aksi(el, e));
    det.addEventListener('input', e => { if (e.target.matches('[data-uang]')) { formatUang(e.target); this.hitungKembali(el); } });
    $('[data-piutang]', el).addEventListener('click', e => { const b = e.target.closest('[data-lunas]'); if (b) this.lunasiPiutang(el, b.dataset.lunas); });
    $('[data-range]', el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.range = b.dataset.r; $$('[data-range] button', el).forEach(x => x.classList.toggle('on', x === b)); $('[data-custom]', el).hidden = b.dataset.r !== 'kustom'; if (b.dataset.r !== 'kustom') this.loadLaporan(el); });
    $('[data-apply]', el).addEventListener('click', () => this.loadLaporan(el));
    $('[data-export]', el).addEventListener('click', e => this.ekspor(el, e.currentTarget));
    $('[name="from"]', el).value = $('[name="to"]', el).value = todayStr(); st.range = 'hari';
  },
  show(el, param) { this.load(el, false); Poll.set('kasir', () => { if (el._st.tab === 'tagihan') return this.load(el, true, true); }, 10000, 45000); if (param && param !== el._st.sel) this.pilih(el, param); },
  async load(el, force, silent) {
    await swr('kasir:list', 'kasirList', {}, d => { el._st.rows = d.rows; el._st.stat = d.stat; this.renderList(el); }, { fresh: 8000, force, silent, onError: r => { $('[data-list]', el).innerHTML = retryBox(r.message); $('[data-kpis]', el).innerHTML = ''; } });
  },
  renderList(el) {
    const st = el._st, s = st.stat || { menunggu: 0, pendapatan: 0, transaksi: 0, piutangBeredar: 0, bpjs: 0 }, q = ($('[data-q]', el).value || '').toLowerCase();
    $('[data-kpis]', el).innerHTML = kpiTile('Menunggu Pembayaran', s.menunggu, 'Tagihan belum dibayar', 'hourglass_top', 'amber') + kpiTile('Pendapatan Hari Ini', rupiah(s.pendapatan), nf(s.transaksi) + ' transaksi', 'payments', 'green') +
      kpiTile('Piutang Beredar', rupiah(s.piutangBeredar), 'Menunggu pembayaran penjamin', 'receipt_long', 'indigo') + kpiTile('Ditanggung BPJS', s.bpjs, 'Hari ini (tanpa biaya pasien)', 'verified_user', 'cyan');
    const rows = (st.rows || []).filter(r => !q || (r.nama + r.rm + r.no + r.id).toLowerCase().indexOf(q) > -1), tunggu = rows.filter(r => r.status === 'BELUM'), lain = rows.filter(r => r.status !== 'BELUM');
    const item = r => { const sb = STATUS_TAGIHAN[r.status] || ['mut', r.status]; return '<button class="rq acc-' + (r.status === 'BELUM' ? 'amber' : r.status === 'LUNAS' ? 'emerald' : 'teal') + (r.id === st.sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '"><span class="rq-no">' + esc(r.no || '—') + '</span><span class="rq-main"><b>' + esc(r.nama) + '</b><small>' + esc(r.rm) + ' • ' + esc(r.penjamin || 'Umum') + ' • ' + esc(r.poli) + '</small><span class="rq-tags">' + badge(sb[1], sb[0]) + '<b>' + esc(rupiah(r.total)) + '</b></span></span><span class="rq-time">' + esc(fmtJam(r.waktu)) + '</span></button>'; };
    $('[data-list]', el).innerHTML = (tunggu.length ? '<div class="list-h">Menunggu pembayaran (' + tunggu.length + ')</div>' + tunggu.map(item).join('') : emptyBox('payments', 'Tidak ada tagihan menunggu', 'Pasien yang selesai diperiksa akan muncul di sini.')) + (lain.length ? '<div class="list-h">Sudah diproses hari ini</div>' + lain.map(item).join('') : '');
  },
  async pilih(el, id) {
    const st = el._st; st.sel = id; this.renderList(el); st.metode = 'TUNAI';
    const box = $('[data-detail]', el); box.innerHTML = skeleton(4);
    const r = await api('kasirDetail', { id });
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    st.d = r.data; this.renderDetail(el);
  },
  renderDetail(el) {
    const st = el._st, d = st.d, t = d.tagihan, p = d.pasien, belum = t.status === 'BELUM', sb = STATUS_TAGIHAN[t.status] || ['mut', t.status];
    const piutangBisa = belum && t.penjamin && t.penjamin !== 'Umum' && String(t.penjamin).toUpperCase().indexOf('BPJS') < 0;
    const rows = t.items.map((i, n) => '<tr><td>' + badge(JENIS_ITEM[i.jenis] || i.jenis, i.jenis === 'OBAT' ? 'info' : i.jenis === 'LAB' ? 'ai' : 'mut') + '</td><td><b>' + esc(i.nama) + '</b>' + (i.tanpaHarga ? '<small class="txt-err">obat di luar master — harga Rp0, tambahkan biaya lain bila perlu</small>' : '') + '</td><td class="r">' + esc(i.qty) + '</td><td class="r">' + esc(rupiah(i.harga)) + '</td><td class="r"><b>' + esc(rupiah(i.subtotal)) + '</b></td><td class="r">' + (belum && (i.jenis === 'LAIN' || i.jenis === 'ADMIN') ? '<button class="icon-btn" data-do="hapus" data-i="' + n + '" aria-label="Hapus rincian">' + ic('delete') + '</button>' : '') + '</td></tr>').join('');
    $('[data-detail]', el).innerHTML =
      '<section class="card pasien-h"><div class="av lg">' + esc(inisial(p.nama)) + '</div><div class="grow"><h2>' + esc(p.nama) + ' ' + badge(d.no, 'ai') + ' ' + badge(sb[1], sb[0]) + '</h2><p>' + esc(umurTeks(p.tgl_lahir)) + ' • ' + esc(jkTeks(p.jk)) + ' • RM <b>' + esc(p.no_rm) + '</b> • ' + esc(d.poli) + '</p><p class="muted">Penjamin: <b>' + esc(t.penjamin || 'Umum') + '</b> • Tagihan ' + esc(t.id) + '</p></div></section>' +
      (t.status === 'DITANGGUNG' ? '<div class="alert alert-ok">' + ic('verified_user') + '<div><b>Pasien BPJS — tanpa biaya untuk pasien</b><span>Pasien tidak melewati kasir. Rincian di bawah hanya untuk pencatatan klinik.</span></div></div>' : '') +
      (t.status === 'PIUTANG' ? '<div class="alert alert-warn">' + ic('receipt_long') + '<div><b>Piutang ' + esc(t.penjamin) + '</b><span>' + esc(t.catatan || '') + '</span></div></div>' : '') +
      '<section class="card"><div class="card-h">' + ic('receipt_long') + '<div><h2>Rincian Tagihan</h2></div>' + (belum ? '<button class="btn btn-ghost btn-sm" data-do="tambah">' + ic('add') + 'Biaya lain</button>' : '') + '</div>' +
      '<div class="table-wrap"><table class="tbl bill"><thead><tr><th>Jenis</th><th>Rincian</th><th class="r">Qty</th><th class="r">Harga</th><th class="r">Subtotal</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="6" class="muted">Belum ada rincian. Pastikan tarif konsultasi sudah diisi di Master Data.</td></tr>') + '</tbody></table></div>' +
      '<div class="totals"><div><span>Subtotal</span><b>' + esc(rupiah(t.subtotal)) + '</b></div>' +
      (belum ? '<div class="diskon"><span>Diskon (Rp)</span><input data-diskon inputmode="numeric" value="' + (t.diskon ? esc(Number(t.diskon).toLocaleString('id-ID')) : '') + '" placeholder="0"><input data-alasan placeholder="Alasan diskon" value="' + esc(t.catatan || '') + '"><button class="btn btn-ghost btn-sm" data-do="diskon">Terapkan</button></div>' : '<div><span>Diskon</span><b>' + esc(rupiah(t.diskon)) + '</b></div>') +
      '<div class="grand"><span>TOTAL</span><b data-total="' + t.total + '">' + esc(rupiah(t.total)) + '</b></div></div></section>' +
      (belum ? '<section class="card"><div class="card-h">' + ic('payments') + '<div><h2>Pembayaran</h2></div></div><div class="pay-methods" data-metode>' + Object.keys(METODE_LABEL).map(k => '<button type="button" class="pm' + (st.metode === k ? ' on' : '') + '" data-m="' + k + '">' + METODE_LABEL[k] + '</button>').join('') + (piutangBisa ? '<button type="button" class="pm' + (st.metode === 'PIUTANG' ? ' on' : '') + '" data-m="PIUTANG">Tagihkan ke penjamin</button>' : '') + '</div>' +
        '<div data-bayar></div></section>' : this.riwayatBayar(d)) +
      '<div class="sticky-bar"><div class="who">' + ic('badge') + '<span><b>' + esc(App.user.nama) + '</b><small>' + (App.user.peran === 'KASIR' ? 'Kasir' : 'Petugas') + ' • ' + esc(d.no) + '</small></span></div><div class="acts">' +
      (belum && d.tahap === 'Kasir' ? '<button class="btn btn-ghost" data-do="panggil">' + ic('volume_up') + 'Panggil</button>' : '') +
      (t.status === 'LUNAS' || t.status === 'PIUTANG' ? '<button class="btn btn-ghost" data-do="kuitansi">' + ic('print') + 'Cetak Kuitansi</button>' : '') +
      (t.status === 'LUNAS' && App.user.peran === 'ADMIN' ? '<button class="btn btn-ghost" data-do="batalbayar">' + ic('cancel') + 'Batalkan Pembayaran</button>' : '') +
      (belum ? '<button class="btn btn-primary" data-do="bayar"><span data-bayar-t></span></button>' : '') + '</div></div>';
    if (belum) this.renderBayar(el);
  },
  riwayatBayar(d) {
    if (!d.pembayaran.length) return '';
    return '<section class="card"><div class="card-h">' + ic('history') + '<div><h2>Riwayat Pembayaran</h2></div></div><table class="tbl sm"><thead><tr><th>Waktu</th><th>Jenis</th><th>Metode</th><th class="r">Jumlah</th><th>Referensi</th><th>Status</th></tr></thead><tbody>' +
      d.pembayaran.map(x => '<tr><td>' + esc(fmtJam(x.waktu)) + '</td><td>' + esc(x.jenis === 'PELUNASAN' ? 'Pelunasan piutang' : 'Pembayaran') + '</td><td>' + esc(METODE_LABEL[x.metode] || x.metode) + '</td><td class="r"><b>' + esc(rupiah(x.jumlah)) + '</b>' + (x.kembalian ? '<small>kembali ' + esc(rupiah(x.kembalian)) + '</small>' : '') + '</td><td>' + esc(x.referensi || '—') + '</td><td>' + badge(x.status === 'SAH' ? 'Sah' : 'Dibatalkan', x.status === 'SAH' ? 'ok' : 'mut') + '</td></tr>').join('') + '</tbody></table></section>';
  },
  renderBayar(el) {
    const st = el._st, t = st.d.tagihan, m = st.metode, box = $('[data-bayar]', el);
    if (m === 'TUNAI') {
      box.innerHTML = '<div class="field"><label>Uang diterima (Rp)</label><input data-uang inputmode="numeric" placeholder="0" autocomplete="off"></div><div class="quick"><button type="button" class="btn btn-ghost btn-sm" data-uangpas>Uang pas</button>' + [50000, 100000, 200000].map(v => '<button type="button" class="btn btn-ghost btn-sm" data-q="' + v + '">' + esc(rupiah(v)) + '</button>').join('') + '</div><div class="change" data-kembali></div>';
    } else if (m === 'PIUTANG') {
      box.innerHTML = '<div class="alert alert-warn sm">' + ic('info') + '<span>Total ' + esc(rupiah(t.total)) + ' dicatat sebagai piutang ' + esc(t.penjamin) + '. Pasien dapat langsung ke ' + (st.d.adaObat ? 'farmasi' : 'selesai') + '.</span></div><div class="field"><label>No. klaim / referensi (opsional)</label><input data-ref placeholder="Contoh: Klaim #1234"></div>';
    } else {
      box.innerHTML = '<div class="alert alert-ok sm">' + ic('info') + '<span>Pembayaran ' + esc(METODE_LABEL[m]) + ' sebesar <b>' + esc(rupiah(t.total)) + '</b>.</span></div><div class="field"><label>Referensi (no. transaksi / 4 digit kartu — opsional)</label><input data-ref placeholder="Contoh: TRF-8891"></div>';
    }
    $('[data-bayar-t]', el).textContent = m === 'PIUTANG' ? 'Tagihkan ke Penjamin' : 'Bayar & Cetak Kuitansi';
    this.hitungKembali(el);
  },
  hitungKembali(el) {
    const st = el._st; if (!st.d || st.metode !== 'TUNAI') return;
    const inp = $('[data-uang]', el), out = $('[data-kembali]', el); if (!inp || !out) return;
    const terima = angka(inp.value), total = st.d.tagihan.total;
    if (!terima) { out.innerHTML = '<span class="muted">Masukkan uang yang diterima.</span>'; return; }
    out.innerHTML = terima >= total ? '<span>Kembalian</span><b class="ok">' + esc(rupiah(terima - total)) + '</b>' : '<span>Kurang</span><b class="err">' + esc(rupiah(total - terima)) + '</b>';
  },
  async aksi(el, e) {
    const st = el._st, t = e.target;
    if (t.closest('[data-retry]')) return this.pilih(el, st.sel);
    const pm = t.closest('[data-m]'); if (pm) { st.metode = pm.dataset.m; $$('[data-m]', el).forEach(x => x.classList.toggle('on', x === pm)); return this.renderBayar(el); }
    if (t.closest('[data-uangpas]')) { const i = $('[data-uang]', el); i.value = st.d.tagihan.total.toLocaleString('id-ID'); return this.hitungKembali(el); }
    const q = t.closest('[data-q]'); if (q) { const i = $('[data-uang]', el); i.value = Number(q.dataset.q).toLocaleString('id-ID'); return this.hitungKembali(el); }
    const b = t.closest('[data-do]'); if (!b) return;
    const act = b.dataset.do, d = st.d;
    if (act === 'kuitansi') return cetakDokumen(b, { jenis: 'kuitansi', id_kunjungan: d.tagihan.idk });
    if (act === 'tambah') return this.modalBiaya(el);
    if (act === 'batalbayar') return this.modalBatal(el);
    await busy(b, async () => {
      if (act === 'panggil') { const r = await api('panggil', { id: d.tagihan.idk }); return r.success ? toast('Nomor ' + r.data.no + ' dipanggil.') : toast(r.message, 'err'); }
      if (act === 'hapus') { const r = await api('kasirUbah', { id: d.tagihan.id, hapus: [Number(b.dataset.i)], diskon: d.tagihan.diskon, catatan: d.tagihan.catatan }); return this.setelahUbah(el, r); }
      if (act === 'diskon') { const r = await api('kasirUbah', { id: d.tagihan.id, diskon: angka($('[data-diskon]', el).value), catatan: $('[data-alasan]', el).value.trim() }); return this.setelahUbah(el, r); }
      if (act === 'bayar') {
        const m = st.metode, payload = { id: d.tagihan.id, metode: m, referensi: ($('[data-ref]', el) || {}).value || '' };
        if (m === 'TUNAI') { payload.diterima = angka(($('[data-uang]', el) || {}).value); if (payload.diterima < d.tagihan.total) return toast('Uang diterima kurang dari total ' + rupiah(d.tagihan.total) + '.', 'warn'); }
        if (m === 'PIUTANG' && !(await confirmDlg('Catat ' + rupiah(d.tagihan.total) + ' sebagai piutang ' + d.tagihan.penjamin + '?', 'Ya, tagihkan'))) return;
        const r = m === 'PIUTANG' ? await api('kasirPiutang', payload) : await api('kasirBayar', payload);
        if (!r.success) return toast(r.message, 'err');
        toast(r.message, 'ok', 5000); clearDataCache();
        const kembali = r.data.kembalian || 0, idk = r.data.id_kunjungan;
        st.sel = ''; st.d = null;
        $('[data-detail]', el).innerHTML = emptyBox('task_alt', m === 'PIUTANG' ? 'Piutang dicatat' : 'Pembayaran diterima', 'Pilih tagihan berikutnya dari daftar.');
        this.load(el, true, true);
        if (kembali > 0) modal({ title: 'Kembalian', body: '<div class="big-change"><span>Kembalikan kepada pasien</span><b>' + esc(rupiah(kembali)) + '</b></div>', actions: [{ label: 'Selesai', cls: 'btn-primary' }], focus: false });
        if (Store.get('autoKuitansi', true)) { toast('Membuat kuitansi… (± 5–10 detik)', 'ok', 2500); const k = await api('dokumen', { jenis: 'kuitansi', id_kunjungan: idk }); if (k.success) simpanPdf(k); else toast(k.message, 'warn'); }
      }
    });
  },
  setelahUbah(el, r) {
    if (!r.success) return toast(r.message, 'err');
    el._st.d.tagihan = r.data; toast(r.message); clearDataCache(); this.renderDetail(el); this.load(el, true, true);
  },
  modalBiaya(el) {
    modal({ title: 'Tambah Biaya Lain', body: '<div class="field"><label>Keterangan *</label><input name="nama" placeholder="Contoh: Jasa racik, materai, transportasi"></div><div class="form-grid"><div class="field"><label>Harga satuan (Rp) *</label><input name="harga" inputmode="numeric" placeholder="0"></div><div class="field"><label>Jumlah</label><input name="qty" type="number" min="1" value="1"></div></div>',
      onOpen: m => $('[name="harga"]', m).addEventListener('input', e => formatUang(e.target)),
      actions: [{ label: 'Batal' }, { label: 'Tambah', cls: 'btn-primary', icon: 'add', close: false, onClick: async m => {
        const nama = $('[name="nama"]', m).value.trim(), harga = angka($('[name="harga"]', m).value); if (!nama) { toast('Isi keterangan biaya.', 'warn'); return false; }
        const d = el._st.d.tagihan, r = await api('kasirUbah', { id: d.id, tambah: [{ nama, harga, qty: $('[name="qty"]', m).value }], diskon: d.diskon, catatan: d.catatan });
        if (!r.success) { toast(r.message, 'err'); return false; } closeModal(); this.setelahUbah(el, r); } }] });
  },
  modalBatal(el) {
    modal({ title: 'Batalkan Pembayaran', body: '<div class="alert alert-warn sm">' + ic('warning') + '<span>Tagihan kembali ke “belum dibayar”. Alur pasien (farmasi/selesai) tidak otomatis ditarik mundur.</span></div><div class="field"><label>Alasan pembatalan *</label><textarea name="alasan" rows="3" placeholder="Contoh: salah input nominal"></textarea></div>',
      actions: [{ label: 'Batal' }, { label: 'Batalkan Pembayaran', cls: 'btn-danger', close: false, onClick: async m => {
        const r = await api('kasirBatalBayar', { id: el._st.d.tagihan.id, alasan: $('[name="alasan"]', m).value.trim() }); if (!r.success) { toast(r.message, 'err'); return false; }
        toast(r.message); closeModal(); clearDataCache(); this.pilih(el, el._st.sel); this.load(el, true, true); } }] });
  },
  /* ----- piutang ----- */
  async loadPiutang(el) {
    const box = $('[data-piutang]', el), r = await api('piutangList');
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    el._piutang = r.data; const tot = r.data.reduce((a, x) => a + x.total, 0);
    box.innerHTML = r.data.length ? '<table class="tbl"><thead><tr><th>Tanggal</th><th>Pasien</th><th>Penjamin</th><th class="r">Total</th><th>Catatan</th><th class="r">Aksi</th></tr></thead><tbody>' + r.data.map(x => '<tr><td>' + esc(fmtTgl(x.tanggal)) + '</td><td><b>' + esc(x.nama) + '</b><small>' + esc(x.rm) + ' • ' + esc(x.id) + '</small></td><td>' + badge(x.penjamin, 'ai') + '</td><td class="r"><b>' + esc(rupiah(x.total)) + '</b></td><td><small>' + esc(x.catatan) + '</small></td><td class="r"><button class="btn btn-primary btn-sm" data-lunas="' + esc(x.id) + '">' + ic('task_alt') + 'Tandai lunas</button></td></tr>').join('') + '</tbody><tfoot><tr><td colspan="3"><b>Total piutang</b></td><td class="r"><b>' + esc(rupiah(tot)) + '</b></td><td colspan="2"></td></tr></tfoot></table>' : emptyBox('verified', 'Tidak ada piutang', 'Semua tagihan penjamin sudah lunas.');
  },
  lunasiPiutang(el, id) {
    const x = (el._piutang || []).find(p => p.id === id);
    modal({ title: 'Tandai Piutang Lunas', body: '<p><b>' + esc(x.nama) + '</b> — ' + esc(x.penjamin) + '<br>Jumlah: <b>' + esc(rupiah(x.total)) + '</b></p><div class="field"><label>Diterima lewat</label><select name="metode">' + Object.keys(METODE_LABEL).filter(k => k !== 'TUNAI').concat(['TUNAI']).map(k => '<option value="' + k + '">' + METODE_LABEL[k] + '</option>').join('') + '</select></div><div class="field"><label>Referensi (opsional)</label><input name="ref" placeholder="No. transfer / klaim"></div>',
      actions: [{ label: 'Batal' }, { label: 'Tandai Lunas', cls: 'btn-primary', close: false, onClick: async m => {
        const r = await api('piutangLunas', { id, metode: $('[name="metode"]', m).value, referensi: $('[name="ref"]', m).value }); if (!r.success) { toast(r.message, 'err'); return false; }
        toast(r.message); closeModal(); clearDataCache(); this.loadPiutang(el); } }] });
  },
  /* ----- laporan & tutup kas ----- */
  payloadLap(el) { const r = el._st.range; return r === 'kustom' ? { range: 'kustom', from: $('[name="from"]', el).value, to: $('[name="to"]', el).value } : { range: r }; },
  async loadLaporan(el) {
    const [r, k] = await Promise.all([api('laporanKeuangan', this.payloadLap(el)), api('kasRingkasan')]);
    if (!r.success) { $('[data-lkpis]', el).innerHTML = retryBox(r.message); return; }
    const d = r.data, s = d.ringkas; el._st.lap = d;
    $('[data-lkpis]', el).innerHTML = kpiTile('Total Pendapatan', rupiah(s.total), nf(s.transaksi) + ' transaksi', 'payments', 'green') + kpiTile('Tunai', rupiah(s.perMetode.TUNAI), 'Uang fisik masuk', 'savings', 'teal') +
      kpiTile('Piutang Beredar', rupiah(s.piutangBeredar), 'Belum dibayar penjamin', 'receipt_long', 'indigo') + kpiTile('Ditanggung BPJS', nf(s.bpjsKunjungan) + ' kunj.', rupiah(s.bpjsNilai) + ' (nilai layanan)', 'verified_user', 'cyan');
    const bars = (obj, warna) => { const ks = Object.keys(obj).filter(x => obj[x] > 0).sort((a, b) => obj[b] - obj[a]), mx = ks.length ? obj[ks[0]] : 1; return ks.length ? '<ol class="bars">' + ks.map((x, i) => '<li><div class="bar-h"><span>' + esc(METODE_LABEL[x] || JENIS_ITEM[x] || x) + '</span><b>' + esc(rupiah(obj[x])) + '</b></div><div class="bar"><i style="width:' + Math.max(4, obj[x] / mx * 100) + '%;background:' + warna[i % warna.length] + '"></i></div></li>').join('') + '</ol>' : '<p class="muted">Belum ada data.</p>'; };
    $('[data-lbars]', el).innerHTML = '<h4>Per metode</h4>' + bars(s.perMetode, CHART_COLORS) + '<h4>Per poli</h4>' + bars(s.perPoli, CHART_COLORS) + '<h4>Per jenis layanan (sebelum diskon)</h4>' + bars(s.perKategori, CHART_COLORS);
    if (k.success) this.renderKas(el, k.data);
  },
  renderKas(el, k) {
    const box = $('[data-kas]', el);
    box.innerHTML = '<div class="kas-r"><div><span>Transaksi sejak tutup kas terakhir</span><b>' + nf(k.transaksi) + '</b></div><div><span>Tunai (seharusnya ada di laci)</span><b>' + esc(rupiah(k.tunai)) + '</b></div><div><span>Non-tunai (transfer/QRIS/debit)</span><b>' + esc(rupiah(k.nonTunai)) + '</b></div></div>' +
      '<div class="field"><label>Uang tunai fisik di laci (Rp)</label><input data-fisik inputmode="numeric" placeholder="0"></div><div class="change" data-selisih></div><div class="field"><label>Catatan</label><input data-kcat placeholder="Opsional"></div><button class="btn btn-primary btn-block" data-tutup>' + ic('lock') + 'Tutup Kas</button>';
    const inp = $('[data-fisik]', box);
    inp.addEventListener('input', () => { formatUang(inp); const f = angka(inp.value), s = f - k.tunai; $('[data-selisih]', box).innerHTML = inp.value ? (s === 0 ? '<span>Sesuai</span><b class="ok">Rp0</b>' : '<span>' + (s > 0 ? 'Lebih' : 'Kurang') + '</span><b class="' + (s > 0 ? 'ok' : 'err') + '">' + esc(rupiah(Math.abs(s))) + '</b>') : ''; });
    $('[data-tutup]', box).addEventListener('click', e => busy(e.currentTarget, async () => {
      if (!inp.value) return toast('Isi jumlah uang tunai di laci (boleh 0).', 'warn');
      const r = await api('kasTutup', { uangFisik: angka(inp.value), catatan: $('[data-kcat]', box).value.trim() });
      if (!r.success) return toast(r.message, 'err'); toast(r.message, 'ok', 6000); this.loadLaporan(el);
    }));
  },
  async ekspor(el, btn) {
    await busy(btn, async () => {
      const d = el._st.lap; if (!d) return toast('Muat laporan dulu.', 'warn');
      try { await muatSheetJS(); } catch (e) { return toast(e.message, 'err'); }
      const wb = XLSX.utils.book_new();
      d.sheets.forEach(s => { const ws = XLSX.utils.aoa_to_sheet([s.headers].concat(s.rows)); ws['!cols'] = s.headers.map(h => ({ wch: Math.max(12, h.length + 2) })); XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31)); });
      XLSX.writeFile(wb, 'Laporan_Keuangan_' + d.range.from + '_sd_' + d.range.to + '.xlsx'); toast('File Excel diunduh.');
    });
  }
});
