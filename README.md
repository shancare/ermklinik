# ERM Klinik — Frontend

Tampilan aplikasi rekam medis elektronik klinik (HTML/CSS/JS murni, tanpa proses build).
Backend: Google Apps Script (`Kode.gs` + `DocEngine.gs`, dikirim terpisah).

## Struktur
```
index.html          ← halaman utama (harus di root)
css/style.css       ← tema "Modern Visionary Clinical Health"
js/config.js        ← SATU-SATUNYA berkas yang perlu diubah: isi GAS_URL
js/core.js          ← API, cache, router, komponen UI
js/pages-*.js       ← halaman: loket, perawat, dokter, lab, farmasi, admin
js/tv.js            ← layar antrian TV & verifikasi dokumen
js/kios.js          ← kios ambil nomor (layar sentuh pasien)
js/pages-kasir.js   ← kasir & pembayaran (tagihan, piutang, laporan, tutup kas)
js/app.js           ← login & kerangka aplikasi
```

## Pasang
1. Edit `js/config.js` → isi `GAS_URL` dengan URL Web App Apps Script (`…/exec`).
2. Unggah folder ini ke GitHub Pages (lihat `PANDUAN-INSTALASI.md`, bagian C).

## Alamat khusus
- Kios ambil nomor: `…/?kiosk=KODE` (tautan lengkap ada di menu *Pengaturan*; tambahkan `&cetak=1` untuk cetak otomatis)
- Layar TV: `…/?layar=TV1` (profil diatur admin di menu *Layar TV*)
- Verifikasi dokumen (dari QR pada PDF): `…/?verifikasi=KODE`
