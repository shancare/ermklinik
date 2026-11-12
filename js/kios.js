'use strict';
/* ============================================================
   KIOS AMBIL NOMOR — layar sentuh untuk pasien (tanpa login).
   Dibuka lewat  index.html?kiosk=KODE   (tambahkan &cetak=1 untuk cetak otomatis)
   Pasien memilih poli -> nomor terbit -> kembali ke layar awal.
   ============================================================ */
const KIOS = { kode: '', cetak: false, sibuk: false, tampilNomor: false, timer: null };

function startKios(kode, cetak) {
  KIOS.kode = kode; KIOS.cetak = cetak;
  document.body.classList.add('kiosk-mode');
  const root = $('#kios'); root.hidden = false;
  root.innerHTML = '<header class="ks-h"><div class="ks-brand"><i>' + ic('local_hospital') + '</i><div><h1 data-klinik>ERM Klinik</h1><small>Selamat datang</small></div></div><div class="ks-clock"><b data-clock>--:--</b><small data-date></small></div></header>' +
    '<main class="ks-m" data-main>' + skeleton(2) + '</main>' +
    '<footer class="ks-f">' + ic('info') + '<span>Ambil nomor, lalu duduk menunggu. Perhatikan layar antrian — Anda akan dipanggil ke loket pendaftaran.</span></footer>';
  ksTick(); setInterval(ksTick, 1000);
  ksMuat(); setInterval(() => { if (!KIOS.sibuk && !KIOS.tampilNomor) ksMuat(); }, 20000);
}
function ksTick() {
  const d = new Date(), c = $('[data-clock]'); if (!c) return;
  c.textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  $('[data-date]').textContent = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
async function ksMuat() {
  const r = await apiGet({ action: 'kiosData', kode: KIOS.kode }, 15000), main = $('[data-main]');
  if (!r.success) {
    if (!KIOS.last) main.innerHTML = '<div class="ks-err">' + ic(r.network ? 'cloud_off' : 'lock') + '<b>' + esc(r.network ? 'Tidak dapat terhubung ke server' : r.message) + '</b><small>' + (r.network ? 'Periksa koneksi internet. Mencoba lagi otomatis…' : 'Hubungi petugas loket.') + '</small></div>';
    return;
  }
  KIOS.last = r.data; $('[data-klinik]').textContent = r.data.klinik.toUpperCase();
  if (!KIOS.tampilNomor) ksPoli(r.data);
}
function ksPoli(d) {
  $('[data-main]').innerHTML = '<h2 class="ks-q">Silakan pilih poli tujuan Anda</h2><div class="ks-grid n' + Math.min(d.poli.length, 6) + '">' +
    d.poli.map(p => '<button class="ks-poli" data-poli="' + esc(p.kode) + '"><span class="ks-ic">' + esc(p.prefix) + '</span><b>' + esc(p.nama) + '</b><small>' + esc(p.ruang || '') + '</small><em>' + (p.menunggu ? p.menunggu + ' orang menunggu' : 'Tidak ada antrean') + '</em></button>').join('') + '</div><div class="ks-msg" data-msg hidden></div>';
  $('.ks-grid').onclick = e => { const b = e.target.closest('.ks-poli'); if (b) ksAmbil(b.dataset.poli); };
}
async function ksAmbil(poli) {
  if (KIOS.sibuk) return;
  KIOS.sibuk = true; $$('.ks-poli').forEach(b => { b.disabled = true; });
  const msg = $('[data-msg]'); msg.hidden = false; msg.className = 'ks-msg'; msg.textContent = 'Mengambil nomor…';
  const r = await api('ambilNomor', { kode: KIOS.kode, poli });
  KIOS.sibuk = false;
  if (!r.success) {
    msg.className = 'ks-msg err'; msg.textContent = r.message || 'Gagal mengambil nomor. Hubungi petugas.';
    setTimeout(() => { $$('.ks-poli').forEach(b => { b.disabled = false; }); msg.hidden = true; }, 3500); return;
  }
  const d = r.data; KIOS.tampilNomor = true;
  $('[data-main]').innerHTML = '<div class="ks-tiket"><div class="ks-ok">' + ic('check_circle') + 'Nomor antrian Anda</div><div class="ks-poli-n">' + esc(d.poli) + '</div><div class="ks-no">' + esc(d.no_antrian) + '</div>' +
    '<p>Silakan duduk dan menunggu. Perhatikan layar antrian — nomor Anda akan dipanggil ke <b>loket pendaftaran</b>.</p><p class="ks-small">Diambil pukul ' + esc(fmtJam(d.waktu)) + ' WIB' + (KIOS.cetak ? ' • nomor sedang dicetak' : '') + '</p><button class="ks-done" data-done>Selesai</button><div class="ks-bar"><i></i></div></div>';
  if (KIOS.cetak) cetakHtml(tiketKartu(d));
  const kembali = () => { clearTimeout(KIOS.timer); KIOS.tampilNomor = false; ksMuat().then(() => { if (KIOS.last) ksPoli(KIOS.last); }); };
  $('[data-done]').onclick = kembali; KIOS.timer = setTimeout(kembali, 12000);
}
