'use strict';
/* ============================================================
   Halaman: Pendaftaran & Antrian (Loket) · Pemeriksaan Perawat (TTV)
   ============================================================ */

function kpiTile(label, value, sub, icon, tone) {
  return '<div class="kpi"><div class="kpi-h"><span>' + esc(label) + '</span><i class="kpi-i t-' + (tone || 'teal') + '">' + ic(icon) + '</i></div>' +
    '<div class="kpi-v">' + value + '</div><div class="kpi-s">' + (sub || '') + '</div></div>';
}
function rosterItem(r, sel) {
  return '<button class="rq acc-' + accentOf(r) + (sel ? ' sel' : '') + '" data-id="' + esc(r.id) + '" aria-label="Pilih ' + esc(r.no) + '">' +
    '<span class="rq-no">' + esc(r.no) + '</span><span class="rq-main"><b>' + esc(r.nama) + '</b>' +
    '<small>' + esc(r.rm) + ' • ' + esc(umurTeks(r.tgl_lahir)) + ' (' + esc(r.jk) + ')</small>' +
    '<span class="rq-tags">' + statusBadge(r.status) + badge(r.penjamin || 'Umum', 'info') + (r.prioritas ? badge('Prioritas', 'err', 'priority_high') : '') + '</span>' +
    (r.keluhan ? '<small class="rq-k">“' + esc(r.keluhan) + '”</small>' : '') + (r.alergi ? '<span class="rq-tags">' + alergiChip(r.alergi) + '</span>' : '') +
    '</span><span class="rq-time">' + esc(fmtJam(r.waktuDaftar)) + '</span></button>';
}

/* ============================================================
   PENDAFTARAN & ANTRIAN LOKET
   Alur: pasien ambil nomor (kios / petugas) -> dipanggil ke loket -> isi data -> teruskan
   ke Perawat ATAU langsung ke pemeriksa (dokter/bidan). Nomor TIDAK berganti.
   ============================================================ */
registerPage('pendaftaran', {
  title: 'Pendaftaran & Antrian', icon: 'how_to_reg', roles: ['LOKET'],
  template() {
    const poli = (App.boot.poli || []);
    return '<div class="page-h"><div><h1>Pendaftaran & Antrian Loket</h1><p>Pasien mengambil nomor dulu. Panggil nomornya, isi data pasien, lalu teruskan ke perawat atau langsung ke pemeriksa — nomor tetap sama.</p></div>' +
      '<button class="btn btn-ghost" data-refresh>' + ic('refresh') + 'Segarkan</button></div>' +
      '<div class="kpis" data-kpis>' + skeleton(4) + '</div>' +
      '<div class="grid-main">' +
      '<div class="col">' +
        '<section class="card"><div class="card-h">' + ic('confirmation_number') + '<div><h2>Antrean Menunggu di Loket</h2><p>Panggil nomor, lalu tekan “Layani” untuk mengisi data pasien</p></div></div><div class="lq-list" data-lq>' + skeleton(3) + '</div></section>' +
        '<section class="card"><div class="card-h">' + ic('person_search') + '<div><h2>Cari Data Pasien Terdaftar</h2><p>Ketik 3 huruf nama, 16 digit NIK, atau No. RM</p></div></div>' +
        '<label class="search">' + ic('search') + '<input type="search" name="q" placeholder="Contoh: Siti, 3271…, RM-2026-0001" autocomplete="off" aria-label="Cari pasien"></label><div class="results" data-results></div></section>' +
        '<section class="card"><div class="card-h">' + ic('person_add') + '<div><h2>Formulir Pasien</h2><p data-mode>Pilih nomor dari antrean loket (tombol “Layani”).</p></div><button class="btn btn-ghost btn-sm" data-reset>' + ic('restart_alt') + 'Bersihkan</button></div>' +
        '<div class="alert alert-ok" data-melayani hidden></div>' +
        '<div class="form-grid">' +
          '<div class="field"><label>No. Rekam Medis</label><input name="no_rm" readonly placeholder="Otomatis saat disimpan"></div>' +
          '<div class="field"><label>NIK (16 digit) <b class="req">*</b></label><input name="NIK" inputmode="numeric" maxlength="16" autocomplete="off" placeholder="16 digit"><label class="chk"><input type="checkbox" name="tanpaNik"> Belum punya NIK (misal bayi)</label></div>' +
          '<div class="field"><label>Nama Lengkap <b class="req">*</b></label><input name="Nama" autocomplete="off" placeholder="Sesuai KTP/KK"></div>' +
          '<div class="field"><label>Tanggal Lahir <b class="req">*</b></label><input type="date" name="Tgl_Lahir" max="' + todayStr() + '"></div>' +
          '<div class="field"><label>Jenis Kelamin <b class="req">*</b></label><div class="seg2"><label><input type="radio" name="JK" value="L"><span>Laki-laki</span></label><label><input type="radio" name="JK" value="P"><span>Perempuan</span></label></div></div>' +
          '<div class="field"><label>No. HP / WhatsApp <b class="req">*</b></label><input name="No_HP" inputmode="tel" placeholder="0812…"></div>' +
          '<div class="field"><label>Jenis Penjamin <b class="req">*</b></label><select name="penjamin"><option>Umum</option><option>BPJS Kesehatan</option><option>Asuransi Swasta</option><option>Perusahaan</option></select></div>' +
          '<div class="field"><label class="warn-l">' + ic('warning') + 'Riwayat Alergi Obat</label><input name="Alergi" placeholder="Contoh: Amoxicillin, Paracetamol"></div>' +
          '<div class="field span2"><label>Keluhan Utama <span class="muted" data-wajibk></span></label><input name="keluhan" placeholder="Ringkas, misal: demam 3 hari / kontrol hamil"></div>' +
          '<div class="field span2"><label>Alamat Domisili</label><textarea name="Alamat" rows="2" placeholder="Jalan, RT/RW, kelurahan, kecamatan, kota"></textarea></div>' +
        '</div></section>' +
      '</div>' +
      '<div class="col">' +
        '<section class="card"><div class="card-h">' + ic('arrow_forward') + '<div><h2>Teruskan ke</h2><p>Setelah data pasien disimpan</p></div></div>' +
        '<div class="seg3" data-tujuan><label><input type="radio" name="tujuan" value="Perawat" checked><span>' + ic('monitor_heart') + '<b>Perawat</b><small>TTV & triase dulu</small></span></label><label><input type="radio" name="tujuan" value="Dokter"><span>' + ic('stethoscope') + '<b>Langsung ke pemeriksa</b><small>Dokter / Bidan</small></span></label></div>' +
        '<div class="field"><label>Dokter / Bidan jaga</label><select name="dokter"><option value="">— Siapa saja —</option></select></div>' +
        '<div class="alert alert-warn sm" data-langsung hidden>' + ic('info') + '<div>Pasien tidak lewat perawat: <b>keluhan</b> dan <b>alergi</b> wajib dicatat di sini. TTV akan dicatat oleh pemeriksa.<label class="chk"><input type="checkbox" name="tanpaAlergi"> Tidak ada alergi</label></div></div>' +
        '<label class="chk danger"><input type="checkbox" name="prioritas"> ' + ic('priority_high') + 'Prioritas khusus (lansia / ibu hamil / darurat)</label>' +
        '<button class="btn btn-primary btn-block btn-lg" data-submit>' + ic('send') + '<span data-submit-t>Simpan & Teruskan</span></button>' +
        '<div class="alert alert-err" data-err hidden></div></section>' +
        '<section class="card"><div class="card-h">' + ic('print') + '<div><h2>Ambilkan Nomor</h2><p>Untuk lansia, kios rusak, atau pasien tanpa tiket</p></div></div>' +
        '<div class="poli-grid" data-poli>' + poli.map(p => '<button type="button" class="poli-btn" data-poli="' + esc(p.kode) + '"><b>' + esc(p.nama) + '</b><small>Awalan ' + esc(p.prefix) + ' • <span data-cnt="' + esc(p.kode) + '">0</span> antre</small></button>').join('') + '</div>' +
        '<button class="btn btn-ghost btn-block" data-ambil>' + ic('confirmation_number') + 'Ambil Nomor Antrian</button>' +
        '<p class="muted" style="font-size:12px">Pilih poli lalu “Ambil Nomor”. Bila pasien sudah di depan Anda dan tidak punya tiket, pilih poli ini lalu isi formulir dan tekan “Simpan & Teruskan” — nomor terbit otomatis.</p>' +
        '<div data-kartu></div></section>' +
      '</div></div>' +
      '<section class="card"><div class="card-h">' + ic('list_alt') + '<div><h2>Daftar Antrian Hari Ini</h2><p>Satu nomor per pasien — terlihat di tahap mana pun ia berada</p></div>' +
        '<div class="filters"><select data-fpoli aria-label="Filter poli"><option value="">Semua poli</option>' + poli.map(p => '<option value="' + esc(p.kode) + '">' + esc(p.nama) + '</option>').join('') + '</select>' +
        '<select data-ftahap aria-label="Filter tahap"><option value="">Semua tahap</option><option>Loket</option><option>Perawat</option><option>Dokter</option><option>Lab</option><option>Farmasi</option><option>Selesai</option></select></div></div>' +
        '<div class="table-wrap" data-table>' + skeleton(4) + '</div></section>';
  },
  init(el) {
    const st = el._st = { rows: [], stat: null, sel: '', selRow: null, pasien: null, poli: '', sudahDaftar: false };
    const q = n => $('[name="' + n + '"]', el);
    const lock = ro => { ['NIK', 'Nama', 'Tgl_Lahir'].forEach(n => { q(n).readOnly = ro; }); $$('[name="JK"]', el).forEach(r => { r.disabled = ro; }); q('tanpaNik').disabled = ro; };
    const setDokter = poliKode => {
      const sel = q('dokter'), dk = (App.boot.dokter || []).filter(d => !poliKode || !d.poli || d.poli === poliKode);
      sel.innerHTML = '<option value="">— Siapa saja —</option>' + dk.map(d => '<option value="' + esc(d.username) + '">' + esc(d.nama) + (d.peran === 'BIDAN' ? ' (Bidan)' : '') + '</option>').join('');
    };
    const cekTujuan = () => {
      const dok = ($$('[name="tujuan"]', el).find(r => r.checked) || {}).value === 'Dokter';
      $('[data-langsung]', el).hidden = !dok; $('[data-wajibk]', el).textContent = dok ? '(wajib untuk langsung ke pemeriksa)' : '(opsional)';
      this.ubahTombol(el);
    };
    const resetForm = () => {
      st.pasien = null; st.sudahDaftar = false; ['no_rm', 'NIK', 'Nama', 'Tgl_Lahir', 'No_HP', 'Alergi', 'Alamat', 'keluhan'].forEach(n => { q(n).value = ''; });
      $$('[name="JK"]', el).forEach(r => { r.checked = false; }); q('tanpaNik').checked = false; q('NIK').disabled = false; q('prioritas').checked = false; q('tanpaAlergi').checked = false; q('penjamin').selectedIndex = 0;
      lock(false); $('[data-err]', el).hidden = true;
    };
    el._reset = resetForm; el._setDokter = setDokter; el._cekTujuan = cekTujuan; el._lock = lock;
    const pilihPasien = p => {
      st.pasien = p; q('no_rm').value = p.no_rm; q('NIK').value = p.nik || ''; q('Nama').value = p.nama; q('Tgl_Lahir').value = p.tgl_lahir; q('No_HP').value = p.no_hp || '';
      q('Alergi').value = p.alergi || ''; q('Alamat').value = p.alamat || ''; $$('[name="JK"]', el).forEach(r => { r.checked = r.value === p.jk; });
      const opt = $$('[name="penjamin"] option', el).find(o => o.textContent === p.penjamin); if (opt) opt.selected = true;
      lock(true); $('[data-mode]', el).textContent = 'Pasien lama — ' + p.nama + ' (' + p.no_rm + '). Kontak, alergi & penjamin masih bisa diubah.'; $('[data-results]', el).innerHTML = '';
    };
    el._pilihPasien = pilihPasien;
    const cari = debounce(async () => {
      const v = q('q').value.trim(), box = $('[data-results]', el);
      if (v.length < 3) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="muted pad">Mencari…</div>';
      const r = await api('cariPasien', { q: v });
      if (!r.success) { box.innerHTML = '<div class="muted pad">' + esc(r.message) + '</div>'; return; }
      box.innerHTML = r.data.length ? r.data.map((p, i) => '<button class="res" data-i="' + i + '"><span class="av">' + esc(inisial(p.nama)) + '</span><span><b>' + esc(p.nama) + '</b><small>' + esc(p.no_rm) + ' • ' + esc(umurTeks(p.tgl_lahir)) + ' (' + esc(p.jk) + ') • ' + esc(p.penjamin) + '</small></span>' + (p.alergi ? alergiChip(p.alergi) : '') + '</button>').join('') : '<div class="muted pad">Tidak ditemukan. Isi formulir untuk mendaftarkan pasien baru.</div>';
      box._data = r.data;
    }, 350);
    q('q').addEventListener('input', cari);
    $('[data-results]', el).addEventListener('click', e => { const b = e.target.closest('.res'); if (b) pilihPasien($('[data-results]', el)._data[+b.dataset.i]); });
    $('[data-reset]', el).addEventListener('click', () => { resetForm(); this.lepas(el); });
    $('[data-poli]', el).addEventListener('click', e => {
      const b = e.target.closest('.poli-btn'); if (!b) return;
      const on = b.classList.contains('on'); st.poli = on ? '' : b.dataset.poli; $$('.poli-btn', el).forEach(x => x.classList.toggle('on', x === b && !on));
      if (!st.sel) { setDokter(st.poli); const p = (App.boot.poli || []).find(x => x.kode === st.poli); if (p) this.setTujuanDefault(el, p.alur); }
      this.ubahTombol(el);
    });
    $('[data-tujuan]', el).addEventListener('change', cekTujuan);
    q('tanpaNik').addEventListener('change', () => { q('NIK').disabled = q('tanpaNik').checked; if (q('tanpaNik').checked) q('NIK').value = ''; });
    $('[data-refresh]', el).addEventListener('click', () => this.load(el, true));
    $('[data-fpoli]', el).addEventListener('change', () => this.renderTable(el));
    $('[data-ftahap]', el).addEventListener('change', () => this.renderTable(el));
    $('[data-submit]', el).addEventListener('click', e => busy(e.currentTarget, () => this.submit(el)));
    $('[data-ambil]', el).addEventListener('click', e => busy(e.currentTarget, () => this.ambil(el)));
    $('[data-lq]', el).addEventListener('click', e => this.aksiTiket(el, e));
    $('[data-table]', el).addEventListener('click', e => { const b = e.target.closest('[data-act=kartu]'); if (b) cetakDokumen(b, { jenis: 'kartu_berobat', no_rm: b.dataset.rm }); });
    setDokter(''); cekTujuan();
  },
  show(el) { this.load(el, false); Poll.set('pendaftaran', () => this.load(el, true, true), 10000, 45000); },
  setTujuanDefault(el, alur) { const v = alur === 'Langsung' ? 'Dokter' : 'Perawat'; $$('[name="tujuan"]', el).forEach(r => { r.checked = r.value === v; }); el._cekTujuan(); },
  ubahTombol(el) {
    const st = el._st, dok = ($$('[name="tujuan"]', el).find(r => r.checked) || {}).value === 'Dokter';
    const t = $('[data-submit-t]', el); if (!t) return;
    t.textContent = (st.sel ? 'Simpan & Teruskan ' : (st.poli ? 'Daftarkan (tanpa tiket) & Teruskan ' : 'Simpan & Teruskan ')) + 'ke ' + (dok ? 'Pemeriksa' : 'Perawat');
  },
  lepas(el) {
    const st = el._st; st.sel = ''; st.selRow = null; $('[data-melayani]', el).hidden = true;
    $('[data-mode]', el).textContent = 'Pilih nomor dari antrean loket (tombol “Layani”).'; this.renderLq(el); this.ubahTombol(el);
  },
  async load(el, force, silent) {
    await swr('antrian:semua', 'antrianList', {}, d => { el._st.rows = d.rows; el._st.stat = d.stat; this.render(el); }, { fresh: 8000, force, silent, onError: r => { $('[data-table]', el).innerHTML = retryBox(r.message); } });
  },
  render(el) {
    const s = el._st.stat || { total: 0, menunggu: 0, dilayani: 0, selesai: 0 }, rows = el._st.rows || [];
    const lq = rows.filter(r => r.tahap === 'Loket');
    $('[data-kpis]', el).innerHTML = kpiTile('Menunggu di Loket', lq.filter(r => r.status === 'Menunggu' || r.status === 'Dilewati').length, 'Belum dipanggil', 'hourglass_top', 'amber') +
      kpiTile('Sedang Dilayani', lq.filter(r => r.status === 'Dipanggil' || r.status === 'Diproses').length, 'Di loket pendaftaran', 'how_to_reg', 'cyan') + kpiTile('Total Antrian Hari Ini', s.total, 'Satu nomor / pasien', 'badge', 'teal') + kpiTile('Selesai Berobat', s.selesai, 'Kunjungan tuntas', 'check_circle', 'green');
    const cnt = {}; lq.forEach(r => { if (r.status === 'Menunggu' || r.status === 'Dilewati') cnt[r.poli] = (cnt[r.poli] || 0) + 1; });
    $$('[data-cnt]', el).forEach(n => { n.textContent = cnt[n.dataset.cnt] || 0; });
    if (el._st.sel && !lq.some(r => r.id === el._st.sel)) this.lepas(el);          // nomor sudah tidak di loket (dibatalkan / diproses petugas lain)
    this.renderLq(el); this.renderTable(el);
  },
  renderLq(el) {
    const st = el._st, lq = (st.rows || []).filter(r => r.tahap === 'Loket');
    $('[data-lq]', el).innerHTML = lq.length ? lq.map(r => '<div class="lq acc-' + accentOf(r) + (r.id === st.sel ? ' sel' : '') + '"><b class="lq-no">' + esc(r.no) + '</b><div class="lq-m"><b>' + esc(r.poliNama) + '</b>' +
      '<small>' + esc(fmtJam(r.waktuDaftar)) + ' • ' + (r.sumber === 'KIOS' ? 'Kios' : 'Petugas') + ' • ' + (r.tiket ? '<i>belum didaftarkan</i>' : esc(r.nama)) + '</small>' +
      '<span class="rq-tags">' + statusBadge(r.status) + (r.prioritas ? badge('Prioritas', 'err', 'priority_high') : '') + '</span></div>' +
      '<div class="acts"><button class="btn btn-amber btn-sm" data-a="panggil" data-id="' + esc(r.id) + '">' + ic('volume_up') + (r.ke > 0 ? 'Ulang' : 'Panggil') + '</button>' +
      '<button class="btn btn-primary btn-sm" data-a="layani" data-id="' + esc(r.id) + '">' + ic('how_to_reg') + 'Layani</button>' +
      '<button class="icon-btn" data-a="lewati" data-id="' + esc(r.id) + '" title="Lewati (tetap bisa dipanggil lagi)" aria-label="Lewati">' + ic('skip_next') + '</button>' +
      '<button class="icon-btn" data-a="batal" data-id="' + esc(r.id) + '" title="Tidak hadir / batalkan" aria-label="Batalkan">' + ic('cancel') + '</button></div></div>').join('') : emptyBox('confirmation_number', 'Tidak ada antrean di loket', 'Nomor yang diambil pasien di kios akan muncul di sini.');
  },
  renderTable(el) {
    const fp = $('[data-fpoli]', el).value, ft = $('[data-ftahap]', el).value;
    const rows = (el._st.rows || []).filter(r => (!fp || r.poli === fp) && (!ft || r.tahap === ft));
    const box = $('[data-table]', el);
    if (!rows.length) { box.innerHTML = emptyBox('inbox', 'Belum ada antrian', 'Pasien yang mengambil nomor akan muncul di sini.'); return; }
    box.innerHTML = '<table class="tbl"><thead><tr><th>No.</th><th>Waktu</th><th>Pasien</th><th>Poli & Pemeriksa</th><th>Tahap</th><th>Status</th><th class="r">Cetak</th></tr></thead><tbody>' + rows.map(r =>
      '<tr class="acc-' + accentOf(r) + '"><td><b class="no">' + esc(r.no) + '</b></td><td>' + esc(fmtJam(r.waktuDaftar)) + '</td>' +
      '<td>' + (r.tiket ? '<span class="muted">Belum didaftarkan</span>' : '<b>' + esc(r.nama) + '</b><small>' + esc(r.rm) + ' • ' + esc(umurTeks(r.tgl_lahir)) + ' (' + esc(r.jk) + ') ' + badge(r.penjamin || 'Umum', 'info') + '</small>' + (r.alergi ? '<small>' + alergiChip(r.alergi) + '</small>' : '')) + '</td>' +
      '<td>' + esc(r.poliNama) + '<small>' + esc(r.dokter || '—') + '</small></td><td>' + badge(TAHAP_LABEL[r.tahap], r.tahap === 'Selesai' ? 'ok' : 'ai') + '</td><td>' + statusBadge(r.status) + '</td>' +
      '<td class="r">' + (r.rm ? '<button class="icon-btn" data-act="kartu" data-rm="' + esc(r.rm) + '" title="Cetak kartu berobat (PDF)" aria-label="Cetak kartu berobat">' + ic('print') + '</button>' : '') + '</td></tr>').join('') + '</tbody></table>';
  },
  async aksiTiket(el, e) {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const act = b.dataset.a, id = b.dataset.id, st = el._st, row = (st.rows || []).find(r => r.id === id);
    if (act === 'layani') return this.layani(el, row);
    await busy(b, async () => {
      if (act === 'batal') { if (!(await confirmDlg('Batalkan nomor ' + row.no + ' (pasien tidak hadir / salah ambil)? Nomor tidak bisa dipakai lagi.', 'Batalkan nomor', true))) return; }
      const r = await api(act === 'panggil' ? 'panggil' : act === 'lewati' ? 'lewati' : 'batalTiket', { id });
      if (!r.success) return toast(r.message, 'err');
      toast(r.message || ('Nomor ' + r.data.no + ' dipanggil.')); clearDataCache(); this.load(el, true, true);
    });
  },
  async layani(el, row) {
    const st = el._st, q = n => $('[name="' + n + '"]', el);
    el._reset(); st.sel = row.id; st.selRow = row; st.poli = ''; $$('.poli-btn', el).forEach(x => x.classList.remove('on'));
    el._setDokter(row.poli);
    const p = (App.boot.poli || []).find(x => x.kode === row.poli); this.setTujuanDefault(el, p ? p.alur : 'Perawat');
    const m = $('[data-melayani]', el); m.hidden = false; m.innerHTML = ic('how_to_reg') + '<div><b>Melayani nomor ' + esc(row.no) + ' — ' + esc(row.poliNama) + '</b><span>' + (row.tiket ? 'Isi data pasien di bawah, atau cari pasien lama.' : 'Data pasien sudah terisi. Pilih tujuan lalu teruskan.') + '</span></div>';
    $('[data-mode]', el).textContent = 'Melayani ' + row.no + '. Pasien baru: isi formulir. Pasien lama: cari di atas.';
    if (row.prioritas) q('prioritas').checked = true;
    if (row.dokter) { const o = $$('[name="dokter"] option', el).find(x => x.textContent.indexOf(row.dokter) > -1); if (o) o.selected = true; }
    if (!row.tiket && row.rm) {                                    // data lama: sudah terdaftar tetapi masih di loket
      st.sudahDaftar = true; q('keluhan').value = row.keluhan || '';
      const r = await api('cariPasien', { q: row.rm }); if (r.success && r.data[0]) el._pilihPasien(r.data[0]);
    }
    this.ubahTombol(el);
    if (row.status === 'Dipanggil') api('mulai', { id: row.id }).then(() => clearDataCache());
    m.scrollIntoView({ behavior: 'smooth', block: 'center' }); this.renderLq(el);
  },
  async ambil(el) {
    const st = el._st;
    if (!st.poli) return toast('Pilih poli terlebih dulu.', 'warn');
    const r = await api('ambilNomorStaf', { poli: st.poli, prioritas: $('[name="prioritas"]', el).checked && !st.sel });
    if (!r.success) return toast(r.message, 'err');
    toast(r.message);
    $('[data-kartu]', el).innerHTML = '<div class="kartu-wrap">' + tiketKartu(r.data) + '<div class="acts"><button class="btn btn-ghost" data-print>' + ic('print') + 'Cetak Nomor</button></div></div>';
    $('[data-print]', el).onclick = () => cetakHtml($('#kartu-print', el).outerHTML);
    clearDataCache(); this.load(el, true, true);
  },
  async submit(el) {
    const st = el._st, q = n => $('[name="' + n + '"]', el), errBox = $('[data-err]', el);
    errBox.hidden = true;
    const gagal = m => { errBox.textContent = m; errBox.hidden = false; errBox.scrollIntoView({ block: 'nearest' }); };
    const tujuan = ($$('[name="tujuan"]', el).find(r => r.checked) || {}).value || 'Perawat';
    if (!st.sel && !st.poli) return gagal('Pilih nomor dari antrean loket (tombol “Layani”), atau pilih poli untuk pasien tanpa tiket.');
    if (st.sel && st.sudahDaftar) {
      const r0 = await api('lanjutLoket', { id: st.sel, tujuan }); if (!r0.success) return gagal(r0.message);
      toast(r0.message); el._reset(); this.lepas(el); clearDataCache(); return this.load(el, true, true);
    }
    const jk = ($$('[name="JK"]', el).find(r => r.checked) || {}).value || '';
    const pasien = { NIK: q('NIK').value.trim(), Nama: q('Nama').value.trim(), Tgl_Lahir: q('Tgl_Lahir').value, JK: jk, No_HP: q('No_HP').value.trim(), Alergi: q('Alergi').value.trim(), Alamat: q('Alamat').value.trim(), tanpaNik: q('tanpaNik').checked };
    if (!st.pasien) {
      if (!pasien.Nama || !pasien.Tgl_Lahir || !jk || !pasien.No_HP) return gagal('Nama, tanggal lahir, jenis kelamin, dan nomor HP wajib diisi.');
      if (!pasien.tanpaNik && !/^\d{16}$/.test(pasien.NIK)) return gagal('NIK harus 16 digit angka (atau centang "Belum punya NIK").');
    }
    const keluhan = q('keluhan').value.trim();
    if (tujuan === 'Dokter') {
      if (!keluhan) return gagal('Keluhan utama wajib diisi bila pasien langsung dikirim ke pemeriksa.');
      if (!pasien.Alergi && !q('tanpaAlergi').checked) return gagal('Isi riwayat alergi atau centang “Tidak ada alergi”.');
    }
    const payload = { tujuan, keluhan, penjamin: q('penjamin').value, dokter: q('dokter').value, prioritas: q('prioritas').checked, tanpaAlergi: q('tanpaAlergi').checked, no_rm: st.pasien ? st.pasien.no_rm : '', pasien };
    const r = st.sel ? await api('layaniLoket', Object.assign({ id: st.sel }, payload)) : await api('daftar', Object.assign({ poli: st.poli }, payload));
    if (!r.success) { gagal(r.code === 'NIK_DUPLIKAT' || (r.data && r.data.code === 'NIK_DUPLIKAT') ? r.message + ' Cari pasien tersebut lalu daftarkan sebagai pasien lama.' : r.message); return; }
    toast(r.message, 'ok', 4500);
    el._reset(); $('[name="q"]', el).value = ''; this.lepas(el); st.poli = ''; $$('.poli-btn', el).forEach(x => x.classList.remove('on')); el._setDokter('');
    clearDataCache(); this.load(el, true, true);
  }
});

/* ============================================================
   PEMERIKSAAN PERAWAT (TTV & TRIASE)
   ============================================================ */
const TRIASE = [
  { l: 1, t: 'Level I: Resusitasi', d: 'Kritis / ancaman nyawa', c: 'rose' },
  { l: 2, t: 'Level II: Urgent', d: 'Mendesak, potensi gawat', c: 'amber' },
  { l: 3, t: 'Level III: Non-Urgent', d: 'Stabil, perlu evaluasi', c: 'cyan' },
  { l: 4, t: 'Level IV: Rutin', d: 'Tidak gawat darurat', c: 'teal' }
];
function tdFlag(s, d) {
  s = Number(s); d = Number(d);
  if (!s || !d) return null;
  if (s >= 180 || d >= 120) return ['Krisis', 'err']; if (s >= 140 || d >= 90) return ['Hipertensi', 'err'];
  if (s >= 120 || d >= 80) return ['Pra-hipertensi', 'warn']; if (s < 90 || d < 60) return ['Hipotensi', 'warn']; return ['Normal', 'ok'];
}
function ttvFlag(k, v, anak) {
  if (v === '' || v == null) return null; v = Number(v);
  if (isNaN(v)) return null;
  if (k === 'suhu') return v >= 37.5 ? ['Febris', 'err'] : v < 36 ? ['Hipotermia', 'warn'] : ['Normal', 'ok'];
  if (k === 'spo2') return v < 95 ? ['Rendah', 'err'] : ['Normal', 'ok'];
  if (anak) return ['Sesuaikan usia', 'mut'];
  if (k === 'nadi') return v < 60 ? ['Bradikardia', 'warn'] : v > 100 ? ['Takikardia', 'err'] : ['Normal', 'ok'];
  if (k === 'rr') return v < 12 ? ['Bradipnea', 'warn'] : v > 20 ? ['Takipnea', 'err'] : ['Eupnea', 'ok'];
  return null;
}
function imtOf(bb, tb) {
  bb = Number(bb); tb = Number(tb);
  if (!bb || !tb) return null;
  const v = bb / Math.pow(tb / 100, 2), k = v < 18.5 ? 'Kurus' : v < 25 ? 'Ideal' : v < 30 ? 'Berlebih' : 'Obesitas';
  return { v: Math.round(v * 10) / 10, k: k, tone: k === 'Ideal' ? 'ok' : 'warn' };
}
function umurTahun(lahir) { const m = String(lahir || '').match(/^(\d{4})/); return m ? new Date().getFullYear() - Number(m[1]) : 30; }

registerPage('perawat', {
  title: 'Pemeriksaan Perawat (TTV)', icon: 'monitor_heart', roles: ['PERAWAT'],
  template() {
    return '<div class="page-h"><div><h1>Pemeriksaan Perawat & Triase</h1><p>Tanda-tanda vital, triase awal, dan pengalihan pasien ke antrian dokter.</p></div><button class="btn btn-ghost" data-refresh>' + ic('refresh') + 'Segarkan</button></div>' +
      '<div class="kpis" data-kpis>' + skeleton(4) + '</div>' +
      '<div class="split"><aside class="roster card"><label class="search">' + ic('search') + '<input type="search" data-q placeholder="Cari No. RM / nama" aria-label="Cari"></label><div data-list>' + skeleton(3) + '</div></aside>' +
      '<div class="detail" data-detail>' + emptyBox('touch_app', 'Pilih pasien dari daftar', 'Daftar menampilkan pasien yang sudah diteruskan dari loket.') + '</div></div>';
  },
  init(el) {
    const st = el._st = { rows: [], sel: '', data: null };
    $('[data-refresh]', el).addEventListener('click', () => this.load(el, true));
    $('[data-q]', el).addEventListener('input', debounce(() => this.renderList(el), 200));
    $('[data-list]', el).addEventListener('click', e => { const b = e.target.closest('.rq'); if (b) this.pilih(el, b.dataset.id); });
    $('[data-detail]', el).addEventListener('input', e => { if (e.target.matches('[data-ttv],[name="nyeri"]')) this.flags(el); });
    $('[data-detail]', el).addEventListener('click', e => this.aksi(el, e));
  },
  show(el, param) { this.load(el, false); Poll.set('perawat', () => this.load(el, true, true), 15000, 60000); if (param && param !== el._st.sel) this.pilih(el, param); },
  async load(el, force, silent) {
    await swr('antrian:perawat', 'antrianList', { tahap: 'Perawat' }, d => { el._st.rows = d.rows; el._st.stat = d.stat; this.renderList(el); }, { fresh: 15000, force, silent, onError: r => { $('[data-list]', el).innerHTML = retryBox(r.message); } });
  },
  renderList(el) {
    const st = el._st, q = ($('[data-q]', el).value || '').toLowerCase(), rows = (st.rows || []).filter(r => !q || (r.nama + r.rm + r.no).toLowerCase().indexOf(q) > -1);
    const all = st.rows || [], s = st.stat || { perTahap: {} };
    $('[data-kpis]', el).innerHTML = kpiTile('Menunggu Triase / TTV', all.filter(r => r.status === 'Menunggu' || r.status === 'Dilewati').length, 'Pasien di antrian perawat', 'hourglass_top', 'amber') +
      kpiTile('Sedang Diperiksa', all.filter(r => r.status === 'Diproses' || r.status === 'Dipanggil').length, 'Dipanggil / diperiksa', 'stethoscope', 'cyan') +
      kpiTile('Masuk Antrian Dokter', (s.perTahap || {}).Dokter || 0, 'Sudah selesai TTV', 'check_circle', 'green') + kpiTile('Prioritas', all.filter(r => r.prioritas).length, 'Perlu didahulukan', 'warning', 'rose');
    $('[data-list]', el).innerHTML = rows.length ? rows.map(r => rosterItem(r, r.id === st.sel)).join('') : emptyBox('inbox', 'Tidak ada pasien menunggu', 'Pasien akan muncul setelah diteruskan dari loket.');
  },
  async pilih(el, id) {
    const st = el._st; st.sel = id; this.renderList(el);
    const box = $('[data-detail]', el); box.innerHTML = skeleton(4);
    const r = await api('perawatDetail', { id });
    if (!r.success) { box.innerHTML = retryBox(r.message); return; }
    st.data = r.data;
    const row = (st.rows || []).find(x => x.id === id);
    if (row && row.status === 'Dipanggil') api('mulai', { id }).then(() => { clearDataCache(); });
    this.renderDetail(el);
  },
  renderDetail(el) {
    const d = el._st.data, p = d.pasien, k = d.kunjungan, pem = d.pem, t = pem.ttv || {}, tr = pem.triase || {}, an = pem.anamnesis || {};
    const v = x => (x === '' || x == null ? '' : esc(x));
    const alergi = an.alergi != null && an.alergi !== '' ? an.alergi : p.alergi;
    const rw = d.riwayat[0];
    const tile = (key, label, unit, inner, wide) => '<div class="tile' + (wide ? ' wide' : '') + '"><div class="tile-h"><span>' + label + '</span><span class="fl" data-fl="' + key + '"></span></div><div class="tile-in">' + inner + '<em>' + unit + '</em></div><div class="tile-note" data-note="' + key + '"></div></div>';
    $('[data-detail]', el).innerHTML =
      '<section class="card pasien-h"><div class="av lg">' + esc(inisial(p.nama)) + '</div><div class="grow"><h2>' + esc(p.nama) + ' ' + badge(p.penjamin || 'Umum', 'info') + ' ' + badge(k.no, 'ai') + '</h2>' +
      '<p>' + esc(umurTeks(p.tgl_lahir)) + ' • ' + esc(jkTeks(p.jk)) + ' • No. RM <b>' + esc(p.no_rm) + '</b> • NIK ' + esc(p.nik || '—') + '</p><p class="muted">Keluhan saat daftar: ' + esc(k.keluhan || '—') + '</p></div></section>' +
      '<div class="alert alert-err" data-alergi' + (alergi ? '' : ' hidden') + '>' + ic('warning') + '<div><b>Peringatan alergi pasien</b><span data-alergi-t>' + esc(alergi) + '</span></div></div>' +
      '<section class="card"><div class="card-h">' + ic('emergency') + '<div><h2>Panel 1 — Triase Awal (ESI / CTAS)</h2></div></div><div class="triase" data-triase>' +
        TRIASE.map(x => '<button type="button" class="tri tri-' + x.c + (Number(tr.level || 4) === x.l ? ' on' : '') + '" data-lvl="' + x.l + '"><b>' + x.t + '</b><small>' + x.d + '</small></button>').join('') + '</div>' +
      '<div class="form-grid"><div class="field"><label>Tingkat Kesadaran (GCS)</label><select name="gcs">' + ['Compos mentis (GCS 15)', 'Apatis (GCS 13–14)', 'Somnolen (GCS 9–12)', 'Sopor / koma (GCS ≤ 8)'].map(o => '<option' + (tr.gcs === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Skala Nyeri (0–10): <b data-nyeri-v>' + (tr.nyeri === '' || tr.nyeri == null ? 0 : tr.nyeri) + '</b></label><input type="range" name="nyeri" min="0" max="10" value="' + (tr.nyeri === '' || tr.nyeri == null ? 0 : tr.nyeri) + '"></div>' +
      '<div class="field span2"><label>Lokasi nyeri / catatan</label><input name="lokasi" value="' + v(tr.lokasi) + '" placeholder="Misal: kepala, perut kanan bawah"></div></div></section>' +
      '<section class="card"><div class="card-h">' + ic('monitor_heart') + '<div><h2>Panel 2 — Tanda-Tanda Vital</h2><p>' + (umurTahun(p.tgl_lahir) < 12 ? 'Pasien anak: penilaian otomatis nadi/napas/tekanan darah dinonaktifkan (rentang normal berbeda tiap usia).' : 'Penilaian otomatis memakai rentang dewasa.') + '</p></div></div><div class="tiles">' +
        tile('td', 'Tekanan Darah', 'mmHg', '<input data-ttv="td_s" inputmode="numeric" value="' + v(t.td_s) + '" aria-label="Sistolik"><span>/</span><input data-ttv="td_d" inputmode="numeric" value="' + v(t.td_d) + '" aria-label="Diastolik">') +
        tile('nadi', 'Frekuensi Nadi', 'x/menit', '<input data-ttv="nadi" inputmode="numeric" value="' + v(t.nadi) + '">') +
        tile('suhu', 'Suhu Tubuh', '°C', '<input data-ttv="suhu" inputmode="decimal" value="' + v(t.suhu) + '">') +
        tile('spo2', 'Saturasi O₂', '%', '<input data-ttv="spo2" inputmode="numeric" value="' + v(t.spo2) + '">') +
        tile('rr', 'Laju Napas', 'x/menit', '<input data-ttv="rr" inputmode="numeric" value="' + v(t.rr) + '">') +
        tile('imt', 'BB / TB', 'kg · cm', '<input data-ttv="bb" inputmode="decimal" value="' + v(t.bb) + '" aria-label="Berat badan"><span>/</span><input data-ttv="tb" inputmode="decimal" value="' + v(t.tb) + '" aria-label="Tinggi badan">') +
      '</div></section>' +
      '<section class="card"><div class="card-h">' + ic('edit_note') + '<div><h2>Panel 3 — Anamnesis Awal</h2><p>Otomatis tampil di bagian Subjektif dokter</p></div></div><div class="form-grid">' +
        '<div class="field"><label>Keluhan Utama <b class="req">*</b></label><textarea name="keluhan" rows="3">' + esc(an.keluhan || k.keluhan || '') + '</textarea></div>' +
        '<div class="field"><label>Riwayat Penyakit Dahulu / Komorbid</label><textarea name="riwayat" rows="3">' + esc(an.riwayat || '') + '</textarea></div>' +
        '<div class="field"><label class="warn-l">' + ic('warning') + 'Riwayat Alergi Obat / Makanan</label><textarea name="alergi" rows="2">' + esc(alergi || '') + '</textarea></div>' +
        '<div class="field"><label>Catatan Khusus Perawat</label><textarea name="catatan" rows="2">' + esc(an.catatan || '') + '</textarea></div></div></section>' +
      (rw ? '<section class="card"><div class="card-h">' + ic('history') + '<div><h2>Kunjungan Terakhir</h2></div></div><div class="last"><b>' + esc(fmtTgl(rw.tanggal)) + '</b> • ' + esc(rw.poli) + ' • ' + esc(rw.dokter) + '<br>' + (rw.diagnosis.length ? rw.diagnosis.map(x => badge((x.kode ? x.kode + ' ' : '') + x.nama, 'info')).join(' ') : '<span class="muted">Belum ada diagnosis</span>') + '<br><small class="muted">Terapi: ' + esc(rw.terapi.join(', ') || '—') + '</small></div></section>' : '') +
      '<div class="sticky-bar"><div class="who">' + ic('badge') + '<span><b>' + esc(App.user.nama) + '</b><small>Perawat • ' + esc(k.no) + '</small></span></div><div class="acts">' +
      '<button class="btn btn-ghost" data-do="panggil">' + ic('volume_up') + 'Panggil</button><button class="btn btn-ghost" data-do="draf">' + ic('save') + 'Simpan Draf</button>' +
      '<button class="btn btn-primary" data-do="kirim">' + ic('send') + 'Kirim ke Antrian Dokter</button></div></div>';
    this.flags(el);
  },
  flags(el) {
    if (!el._st.data) return;
    const box = $('[data-detail]', el), g = k => { const i = $('[data-ttv="' + k + '"]', box); return i ? i.value.trim().replace(',', '.') : ''; };
    const anak = umurTahun(el._st.data.pasien.tgl_lahir) < 12;
    const set = (key, f, note) => { const fl = $('[data-fl="' + key + '"]', box), tile = fl && fl.closest('.tile'); if (!fl) return; fl.innerHTML = f ? badge(f[0], f[1]) : ''; tile.classList.toggle('bad', !!f && f[1] === 'err'); $('[data-note="' + key + '"]', box).textContent = note || ''; };
    set('td', anak ? null : tdFlag(g('td_s'), g('td_d')));
    set('nadi', ttvFlag('nadi', g('nadi'), anak)); set('suhu', ttvFlag('suhu', g('suhu'), anak), g('suhu') && Number(g('suhu')) >= 37.5 ? 'Δ +' + (Math.round((Number(g('suhu')) - 36.5) * 10) / 10) + '°C dari normal' : '');
    set('spo2', ttvFlag('spo2', g('spo2'), anak)); set('rr', ttvFlag('rr', g('rr'), anak));
    const im = imtOf(g('bb'), g('tb')); set('imt', im ? ['IMT ' + im.v + ' ' + im.k, im.tone] : null);
    const nv = $('[name="nyeri"]', box); if (nv) $('[data-nyeri-v]', box).textContent = nv.value;
  },
  collect(el, kirim) {
    const box = $('[data-detail]', el), ttv = {};
    $$('[data-ttv]', box).forEach(i => { ttv[i.dataset.ttv] = i.value.trim().replace(',', '.'); });
    const lvl = ($('.tri.on', box) || {}).dataset; const n = x => $('[name="' + x + '"]', box).value.trim();
    return { id: el._st.sel, kirim: kirim, ttv: ttv, triase: { level: lvl ? Number(lvl.lvl) : 4, gcs: n('gcs'), nyeri: n('nyeri'), lokasi: n('lokasi') }, anamnesis: { keluhan: n('keluhan'), riwayat: n('riwayat'), alergi: n('alergi'), catatan: n('catatan') } };
  },
  async aksi(el, e) {
    const tri = e.target.closest('.tri'); if (tri) { $$('.tri', el).forEach(x => x.classList.toggle('on', x === tri)); return; }
    const retry = e.target.closest('[data-retry]'); if (retry) return this.pilih(el, el._st.sel);
    const b = e.target.closest('[data-do]'); if (!b) return;
    const st = el._st, act = b.dataset.do;
    await busy(b, async () => {
      if (act === 'panggil') { const r = await api('panggil', { id: st.sel }); return r.success ? toast('Nomor ' + r.data.no + ' dipanggil.') : toast(r.message, 'err'); }
      const r = await api('simpanTTV', this.collect(el, act === 'kirim'));
      if (!r.success) return toast(r.message, 'err');
      toast(r.message); clearDataCache();
      if (act === 'kirim') { st.sel = ''; st.data = null; $('[data-detail]', el).innerHTML = emptyBox('check_circle', 'Pasien diteruskan ke dokter', 'Pilih pasien berikutnya dari daftar.'); }
      this.load(el, true, true);
    });
  }
});
