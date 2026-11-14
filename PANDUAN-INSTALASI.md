# Panduan Instalasi — ERM Klinik

Aplikasi rekam medis elektronik klinik: **pasien ambil nomor (kios/petugas)** → loket pendaftaran → perawat (TTV) *atau langsung ke dokter/bidan* → pemeriksaan (SOAP, ICD-10, e-resep, order lab) → laboratorium → **kasir (non-BPJS)** → farmasi, lengkap dengan layar antrian TV, kuitansi, dan dashboard. **Satu nomor dipakai sepanjang kunjungan.**

## 0. Isi paket

| Berkas | Fungsi | Dipasang di |
|---|---|---|
| `Kode.gs` | Backend API + database (Google Sheets) | Google Apps Script |
| `DocEngine.gs` | Cetak PDF resep, surat sakit, surat rujukan, hasil lab, kartu berobat (ber-QR) | Google Apps Script |
| `appsscript.json` | Pengaturan proyek Apps Script (zona waktu, akses web app) | Google Apps Script |
| `ERM-Klinik-Frontend.zip` | Tampilan aplikasi (`index.html`, `css/`, `js/`) | GitHub Pages |
| `PANDUAN-INSTALASI.md` | Dokumen ini (termasuk cara memperbarui dari versi sebelumnya) | — |

**Cara kerjanya:** tampilan (frontend) ada di GitHub Pages; data tersimpan di Google Sheets milik Anda; Google Apps Script menjadi "pelayan" yang menghubungkan keduanya. Tiga langkah besar: **A. pasang backend → B. sambungkan frontend → C. unggah ke GitHub Pages.**

---

## Sudah memasang versi sebelumnya? Perbarui ke versi 3 (kasir & pembayaran)

Versi 3 menambah **kasir & pembayaran**: tagihan otomatis (konsultasi + tindakan + lab + obat), pembayaran tunai/transfer/QRIS/debit, **piutang asuransi/perusahaan**, kuitansi PDF, tutup kas, laporan pendapatan, dan pendapatan di dashboard. **Pasien BPJS tidak melewati kasir** (langsung ke farmasi); pasien umum, asuransi swasta, dan perusahaan membayar/ditagihkan di kasir **sebelum** mengambil obat. Data lama **tidak dihapus**.

1. Di Apps Script, ganti isi `Kode` dan `DocEngine` dengan berkas versi 3, lalu simpan.
2. Jalankan fungsi **`migrasiKeV3`** (sudah mencakup migrasi versi 2, jadi cukup ini). Fungsi ini menambah sheet `Tarif`, `Tagihan`, `Pembayaran`, `Tutup_Kas` dan kolom `Pemeriksaan.Layanan`, mengisi **tarif CONTOH**, menambah area **Kasir** ke profil layar TV, dan membuat template kuitansi.
3. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.**
4. Unggah frontend versi 3 (salin `js/config.js` lama Anda menimpa yang baru, lalu `git add .` → `git commit -m "versi 3"` → `git push`), lalu muat ulang paksa (**Ctrl+Shift+R**).
5. **Wajib sebelum dipakai:** buka *Master Data → Tarif & Tindakan* dan ganti harga contoh dengan tarif klinik Anda (konsultasi per poli, tindakan, biaya administrasi). Harga obat diatur di *Farmasi → Stok Obat*, harga paket lab di *Master Data → Pemeriksaan Lab*.
6. Buat akun **Kasir** di menu Pengguna (petugas loket juga otomatis bisa membuka halaman Kasir).

> Selama migrasi V3 belum dijalankan, aplikasi tetap berjalan dengan alur lama (tanpa kasir) — tidak ada yang rusak. Kasir bisa dimatikan kapan saja di *Pengaturan → Kasir & pembayaran*.

---

## Pembaruan sebelumnya: versi 2

Versi 2 menambah: **ambil nomor lebih dulu (kios mandiri + dibantu petugas)**, **pilihan tujuan setelah loket (perawat atau langsung ke dokter/bidan)**, **peran Bidan** (Poli KIA), pembatalan nomor "tidak hadir", dan label Dokter/Bidan pada dokumen PDF. Data lama **tidak dihapus**.

1. Di Apps Script, ganti isi `Kode` dan `DocEngine` dengan berkas versi 2, lalu simpan.
2. Pilih fungsi **`migrasiKeV2`** di daftar Run → **Run**. Fungsi ini menambah kolom baru (Poli.Alur, Kunjungan.Sumber), mengisi alur bawaan poli (Gigi & KIA = langsung ke pemeriksa, lainnya via perawat — bisa diubah di Master Data), membuat **kode kios**, dan membuat ulang template dokumen bawaan (label Dokter/Bidan). Template lama dipindah ke Sampah Drive; bila Anda pernah mengedit template secara manual, salin dulu isinya dari Sampah.
3. Baca log: akan tertulis kode kios dan daftar perubahan. Aman dijalankan ulang.
4. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** (URL `/exec` tidak berubah.)
5. Unggah frontend versi 2: ekstrak ZIP baru, **salin `js/config.js` lama Anda** (berisi `GAS_URL`) menimpa `js/config.js` yang baru, lalu di terminal pada folder tersebut: `git add .` → `git commit -m "versi 2"` → `git push` (lihat bagian C6).
6. Buka aplikasi, tekan **Ctrl+Shift+R** (muat ulang paksa) agar berkas lama di browser terganti.

> Fungsi yang berakhiran garis bawah (`_`) tidak tampil di daftar Run. Fungsi yang boleh Anda jalankan: `setupAppEnvironment`, `migrasiKeV2`, `migrasiKeV3`, `setupTemplateDokumen`, `perbaruiTemplateDokumen`, `resetPasswordAdmin`, `setupDataContoh`, `nyalakanKeepWarm`, `matikanKeepWarm`.

---

## A. Pasang backend (Google Apps Script) — ± 10 menit

Gunakan akun Google yang akan **memiliki** data klinik (sebaiknya akun khusus klinik, bukan akun pribadi).

1. Buka <https://script.google.com> → **New project**. Beri nama `ERM Klinik`.
2. Di editor, ganti isi berkas `Code.gs` dengan seluruh isi **`Kode.gs`** (hapus yang lama, tempel yang baru). Ubah nama berkas menjadi `Kode`.
3. Klik tanda **+** di samping *Files* → **Script** → beri nama `DocEngine` → tempel seluruh isi **`DocEngine.gs`**.
4. (Disarankan) Buka **Project Settings (ikon roda gigi)** → centang **Show "appsscript.json" manifest file in editor**. Kembali ke *Editor*, buka `appsscript.json`, ganti isinya dengan isi berkas **`appsscript.json`** dari paket ini.
5. Pilih fungsi **`setupAppEnvironment`** di menu dropdown atas → klik **Run**.
   - Pertama kali akan muncul permintaan izin: **Review permissions** → pilih akun → *Advanced* → *Go to ERM Klinik (unsafe)* → **Allow**. (Peringatan ini normal untuk skrip buatan sendiri.)
   - Tunggu hingga selesai, lalu buka **Execution log** (di bawah editor).
6. Di log akan tertulis:
   ```
   ✅ Setup selesai!
      Login pertama  -> username: admin   password: xxxxxxxxxx
   ```
   **Catat password itu.** Setup membuat otomatis: folder Drive "ERM Klinik", spreadsheet database (16 sheet), data awal (4 poli, 8 obat contoh, 4 paket lab), 2 profil layar TV, dan 5 template dokumen (Google Docs), dan **kode kios** untuk halaman ambil nomor.
7. Klik **Deploy → New deployment** → ikon roda gigi → **Web app**:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
   - **Deploy** → salin **Web app URL** (berakhiran `/exec`). Simpan, dipakai di langkah B.
8. (Opsional) Untuk uji coba, jalankan `setupDataContoh` — membuat akun contoh `loket1`, `perawat1`, `dokter1`, `bidan1` (Poli KIA), `lab1`, `farmasi1` (password di log). **Hapus/nonaktifkan akun contoh sebelum dipakai sungguhan.**

> **Lupa password admin?** Jalankan fungsi `resetPasswordAdmin` dari editor; password baru muncul di log.
> **Mengubah kode backend di kemudian hari?** Setelah menyimpan: **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. URL tidak berubah.

---

## B. Sambungkan frontend ke backend — 1 menit

1. Ekstrak **`ERM-Klinik-Frontend.zip`**. Hasil ekstraksi adalah folder yang berisi **`index.html`**, folder **`css`**, dan folder **`js`**.
2. Buka **`js/config.js`** dengan Notepad/TextEdit, ganti tulisan `PASTE_URL_EXEC_DI_SINI` dengan URL `/exec` dari langkah A7:
   ```js
   const GAS_URL = 'https://script.google.com/macros/s/AKfycb.../exec';
   ```
   Simpan.

---

## C. Unggah ke GitHub Pages (lewat terminal)

> **Aturan emas:** folder yang di-`git init` adalah **folder hasil ekstraksi ZIP yang langsung berisi `index.html`**. Jangan masuk lebih dalam, jangan naik satu tingkat.

### C1. Pasang Git (sekali saja)
- **Windows:** unduh dari <https://git-scm.com/download/win> → install dengan pengaturan bawaan. Buka **Git Bash** (cari di Start Menu).
- **Mac:** buka *Terminal*, ketik `git --version`; bila diminta, pilih **Install** (Command Line Tools).
- Cek: `git --version` harus menampilkan nomor versi.
- Perkenalkan diri (ganti dengan data Anda):
  ```bash
  git config --global user.name "Nama Anda"
  git config --global user.email "email@anda.com"
  ```

### C2. Akun & repository GitHub
1. Daftar di <https://github.com> (gratis).
2. Tombol **+** → **New repository** → nama: `erm-klinik` → pilih **Public** (wajib untuk Pages gratis) → **JANGAN** centang README/.gitignore/license → **Create repository**.
   > Karena repository publik, **tidak ada data pasien di dalamnya** — hanya tampilan. Data ada di Google Sheets Anda.

### C3. Masuk ke folder yang benar & cek
Di terminal, pindah ke folder hasil ekstraksi (contoh Windows Git Bash — sesuaikan lokasinya):
```bash
cd ~/Downloads/ERM-Klinik-Frontend
ls
```
**Gerbang pemeriksaan — hasil `ls` harus memuat:** `index.html  css  js  README.md  PANDUAN-INSTALASI.md`.
Bila yang terlihat justru folder lain (mis. `ERM-Klinik-Frontend` lagi), masuk satu tingkat (`cd` ke dalamnya) sampai `index.html` terlihat. **Jangan lanjut sebelum `index.html` terlihat.**

### C4. Unggah
```bash
git init
git add .
git commit -m "ERM Klinik pertama"
git branch -M main
git remote add origin https://github.com/NAMA-AKUN-ANDA/erm-klinik.git
git push -u origin main
```
Saat diminta login:
- **Username:** nama akun GitHub Anda.
- **Password:** GitHub **tidak menerima password biasa** — pakai *Personal Access Token*: GitHub → foto profil → **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token (classic)** → centang **repo** → Generate → salin token (hanya tampil sekali) → tempel sebagai password.

Periksa di browser: halaman repository harus menampilkan **`index.html`, `css`, `js`** langsung di daftar teratas.

### C5. Aktifkan GitHub Pages
Repository → **Settings → Pages** → *Build and deployment*: **Source = Deploy from a branch** → **Branch = `main`**, folder **`/ (root)`** → **Save**. Tunggu 1–3 menit. Alamat situs:
```
https://NAMA-AKUN-ANDA.github.io/erm-klinik/
```

### C6. Memperbarui nanti (mis. mengganti `GAS_URL`)
Edit berkas di folder tersebut, lalu:
```bash
git add .
git commit -m "pembaruan"
git push
```
Bila muncul `Updates were rejected because the remote contains work...` → jalankan `git pull --rebase origin main` lalu `git push`.

---

## D. Pengaturan awal di aplikasi (sebagai admin)

1. Buka alamat situs → masuk dengan `admin` + password dari log. Klik nama Anda (kanan atas) → **Ganti password**.
2. **Pengaturan:** isi nama klinik, alamat, telepon, teks pengumuman layar TV, dan **URL situs ini** (alamat GitHub Pages) → agar QR pada PDF membuka halaman verifikasi keaslian.
3. **Master Data → Poli:** sesuaikan poli dan **awalan nomor** (A, B, C, …). **Pemeriksaan Lab:** sesuaikan paket dan nilai rujukan.
4. **Pengguna:** buat akun tiap petugas dan pilih perannya (Admin, Loket, Perawat, Dokter, **Bidan**, Laboratorium, Farmasi). Untuk dokter/bidan, isi **Poli** agar antriannya hanya poli tersebut (mis. bidan → Poli KIA/KB).
   - **Master Data → Poli → “Alur bawaan setelah loket”:** *Via perawat* atau *Langsung ke dokter/bidan*. Ini hanya pilihan awal; petugas loket tetap bisa mengubahnya untuk tiap pasien.
5. **Farmasi → Stok Obat:** ganti obat contoh dengan stok sebenarnya (batas minimum, batch, kedaluwarsa).
6. **Layar TV:** buka menu *Layar TV*; tiap profil punya tautan `…/?layar=ID`.
7. **Tarif & kasir:** *Master Data → Tarif & Tindakan* — isi tarif konsultasi per poli, daftar tindakan (mis. nebulizer, jahit luka), dan biaya yang ditambahkan otomatis ke setiap tagihan (mis. administrasi). Aktif/nonaktifkan kasir di *Pengaturan*.
8. **Kios ambil nomor:** buka menu *Pengaturan* → kartu *Kios Ambil Nomor* → salin tautan `…/?kiosk=KODE`.

### Memasang kios ambil nomor (tablet / PC dekat pintu masuk)
1. Buka tautan kios di browser perangkat kios, tekan **F11** (layar penuh). Pasien cukup menyentuh poli tujuan → nomor besar tampil 12 detik lalu layar kembali awal.
2. Punya printer tiket/thermal? Pakai tautan **“+ cetak otomatis”** (`…&cetak=1`); nomor tercetak otomatis (atur printer sebagai bawaan peramban; untuk cetak tanpa dialog jalankan Chrome dengan opsi `--kiosk-printing`).
3. **Keamanan:** hanya perangkat dengan kode kios yang dapat menerbitkan nomor. Kios dibatasi 10 nomor/menit, jeda 2 detik per poli, dan maksimal 80 nomor yang menunggu didaftarkan. Bila tautan bocor, klik **Ganti kode kios** lalu perbarui tautan di perangkat kios.
4. Prioritas (lansia/ibu hamil/darurat) sengaja **tidak** ada di kios, supaya tidak disalahgunakan untuk menyerobot antrean. Petugas loket menandai prioritas saat mengambilkan nomor atau saat melayani.

### Memasang layar antrian di TV
1. Buka tautan profil di browser TV/mini-PC, tekan **F11** (layar penuh).
2. Tekan tombol **Aktifkan Suara** satu kali (aturan browser — suara tidak bisa aktif otomatis).
3. Contoh pembagian: *TV pintu masuk* = Loket; *TV ruang tunggu poli* = Poli/Dokter + Laboratorium; *TV apotek* = Farmasi. Buat/ubah profil di menu *Layar TV*. Layar tidak pernah menampilkan nama atau data medis pasien.

---

## E. Alur kerja harian

| Peran | Yang dilakukan |
|---|---|
| **Pasien** | Ambil nomor di kios (pilih poli) → duduk menunggu, perhatikan layar TV |
| **Loket** | Panggil nomor di *Antrean Menunggu di Loket* → **Layani** → isi data pasien (atau cari pasien lama) → pilih tujuan **Perawat** atau **Langsung ke pemeriksa** → **Simpan & Teruskan**. Pasien tidak hadir → ikon **Batalkan**. Pasien tanpa tiket/lansia → **Ambilkan Nomor** |
| **Perawat** | Pilih pasien → isi triase & TTV (penilaian otomatis) & anamnesis → **Kirim ke Antrian Dokter** |
| **Dokter / Bidan** | Pilih **Tindakan & Layanan** yang dilakukan (tanpa melihat nominal) agar masuk tagihan. Bila pasien langsung dari loket: catat **TTV** sendiri di bagian atas. Lihat TTV + linimasa riwayat → isi SOAP, diagnosis ICD-10, resep (ada peringatan alergi) → bila perlu **Kirim ke Laboratorium** → setelah hasil kembali → **Selesaikan Kunjungan** |
| **Laboratorium** | **Terima Sampel** → isi hasil (Normal/Tinggi/Rendah otomatis) → **Validasi & Kirim ke Dokter** → cetak PDF |
| **Kasir** (atau Loket) | Buka tagihan pasien (muncul setelah dokter/bidan menyelesaikan kunjungan) → tambah **biaya lain**/beri **diskon** bila perlu → pilih metode **Tunai / Transfer / QRIS / Debit** (tunai: isi uang diterima, kembalian tampil otomatis) atau **Tagihkan ke penjamin** (asuransi/perusahaan) → **Bayar & Cetak Kuitansi**. Akhir shift: **Laporan & Tutup Kas** |
| **Farmasi** | Resep baru muncul **setelah pasien lunas** (pasien BPJS langsung muncul). Telaah resep → **Mulai Racik** → **Siap & Panggil** (nomor tampil di TV) → verifikasi 5 Benar → **Serahkan** (stok berkurang otomatis) |
| **Admin** | Dashboard, unduh Excel, layar TV, master data, pengguna, pengaturan |

**Satu nomor, sepanjang kunjungan:** nomor yang diambil di kios (mis. `A-015`) tidak berganti, dari loket sampai obat diterima. Layar TV menampilkannya di tahap yang sedang dilalui pasien (Loket → Triase → Poli → Lab → Farmasi). Nomor di-reset tiap hari, terpisah per poli.

**Pembayaran:** alur pasien non-BPJS: Dokter/Bidan → **Kasir** → Farmasi. Pasien **BPJS** langsung ke Farmasi (tagihan tetap dicatat sebagai *ditanggung* untuk laporan). Tagihan dibuat otomatis dari tarif konsultasi poli + tindakan yang dipilih dokter/bidan + paket lab + obat resep + biaya otomatis; **harga di-"foto" saat tagihan dibuat**, jadi perubahan tarif tidak mengubah tagihan lama. Rincian klinis tidak bisa dihapus kasir (hanya biaya lain/administrasi). *Asuransi swasta & perusahaan* dapat **ditagihkan** (status piutang) lalu ditandai lunas di tab **Piutang** saat penjamin membayar. Pembatalan pembayaran hanya oleh **Admin** dengan alasan, dan tercatat di log. Kas shift ditutup di tab **Laporan & Tutup Kas** (selisih uang fisik vs catatan tercatat).

**Langsung ke pemeriksa (tanpa perawat):** keluhan utama dan alergi (atau centang *Tidak ada alergi*) **wajib** diisi di loket, karena tidak ada perawat yang menanyakannya. TTV lalu dicatat oleh dokter/bidan.

**Poli KIA/KB:** pemeriksanya bidan. Bidan memakai halaman pemeriksaan yang sama dengan dokter (SOAP, diagnosis ICD-10 termasuk kode kehamilan/KB, e-resep, order lab, surat). *Saat ini bidan diberi akses penuh ke resep dan order lab; bila kebijakan klinik berbeda, kabari pengembang untuk membatasinya per peran.*

**Dokumen PDF:** Loket (kartu berobat), Dokter (resep, surat sakit, surat rujukan), Lab (hasil), Farmasi (resep). Pembuatan memakan ± 5–10 detik. PDF otomatis diarsipkan di Drive → *ERM Klinik / Berkas Pasien / (No. RM)*.

**Mengubah tampilan dokumen:** buka Drive → *ERM Klinik / Template Dokumen*, edit Google Docs-nya. Pertahankan penanda `{{…}}` (mis. `{{NAMA_PASIEN}}`, `{{TABEL_OBAT}}`, `{{QR}}`). Daftar lengkap penanda ada pada konstanta `DE_PLACEHOLDER` di `DocEngine.gs`.

---

## F. Performa, kuota, dan keamanan

- **Beban:** tiap layar petugas menyegarkan data tiap 15 detik saat aktif (melambat saat diam). Layar TV membaca dari cache sehingga ringan. Untuk klinik dengan puluhan pengguna bersamaan, aktifkan fungsi `nyalakanKeepWarm` (menjaga server tetap hangat, memakai ± 10–20 menit kuota trigger/hari).
- **Batas Apps Script:** tulis data diserialkan (satu per satu) demi mencegah nomor ganda; setiap aksi biasanya < 2 detik, pembuatan PDF 5–10 detik. Akun Google gratis memiliki kuota harian (mis. sekitar 20.000 pemanggilan URL dan 90 menit trigger per hari — angka dapat berubah, cek dokumentasi Google). Bila klinik sangat ramai, pertimbangkan Google Workspace.
- **Pertumbuhan data:** Google Sheets nyaman hingga puluhan ribu baris per sheet. Arsipkan sheet `Antrian`, `Riwayat_Tahap_Antrian`, dan `Log_Aktivitas` per tahun (salin ke spreadsheet arsip, kosongkan data lama).
- **Cadangan:** buat salinan spreadsheet database secara berkala (File → Make a copy), minimal mingguan.
- **Keamanan:** semua pemanggilan data memerlukan login (token bertanda tangan, berlaku 12 jam; akun yang dinonaktifkan langsung kehilangan akses). Password disimpan ter-hash; 5 kali salah → dikunci 10 menit. Aktivitas penting tercatat di sheet `Log_Aktivitas`. **Jangan** membagikan spreadsheet database ke siapa pun selain pemilik/admin.
- **Kepatuhan:** Google Sheets/Drive bukan sistem rekam medis tersertifikasi. Sebelum dipakai untuk pelayanan sungguhan, pastikan sesuai ketentuan rekam medis dan perlindungan data pribadi yang berlaku bagi klinik Anda (mis. Permenkes tentang Rekam Medis dan UU Pelindungan Data Pribadi) dan konsultasikan dengan penanggung jawab klinik.

---

## G. Yang belum ada di aplikasi ini

Desain referensi (Stitch) memuat beberapa konsep yang **tidak** dibangun karena membutuhkan layanan eksternal: sinkronisasi **SATUSEHAT/HL7-FHIR**, tarik data **analyzer lab (LIS)**, **dikte suara** & **asisten diagnosis AI**, serta tanda tangan multi-pejabat ber-PIN. **Pembayaran** dicatat manual oleh kasir; **tidak ada** integrasi gateway otomatis (QRIS dinamis/virtual account), klaim BPJS (INA-CBG/e-klaim), faktur pajak, maupun akuntansi lengkap. Untuk pajak dan kewajiban kuitansi, konsultasikan dengan akuntan klinik. Penilaian TTV otomatis memakai rentang dewasa (untuk anak < 12 tahun dinonaktifkan kecuali suhu & SpO₂).

---

## H. Pemecahan masalah

| Gejala | Penyebab | Solusi |
|---|---|---|
| Layar login: "GAS_URL belum diisi" | `js/config.js` belum diubah / belum di-push | Ikuti langkah B lalu C6 |
| Halaman putih / tanpa gaya, atau 404 di Pages | Folder yang di-push salah (file rata atau terbungkus folder) | Pastikan `index.html`, `css/`, `js/` terlihat di **root** repo GitHub; ulangi C3–C4 |
| "Server membalas HTTP … bukan JSON" | URL `/exec` salah, atau akses deployment bukan *Anyone* | Cek langkah A7; buka URL `/exec?action=ping` di browser — harus tampil `{"success":true…}` |
| Mengubah kode backend tapi tidak berefek | Deployment belum diberi versi baru | Deploy → Manage deployments → Edit → New version |
| "Sheet … tidak ditemukan" | Setup belum dijalankan | Jalankan `setupAppEnvironment` |
| Cetak PDF gagal: "Template belum dibuat" | Pembuatan template saat setup gagal | Di editor Apps Script pilih fungsi **`setupTemplateDokumen`** di daftar Run → **Run** (izinkan akses bila diminta). Aman diulang. Tidak perlu deploy ulang. Bila percobaan sebelumnya gagal di tengah jalan, hapus dokumen setengah jadi berjudul "Template — …" yang tertinggal di **My Drive** (di luar folder ERM Klinik). |
| Kios: “Kode kios tidak valid” | Kode diganti admin / tautan salah | Salin tautan kios terbaru dari *Pengaturan* |
| Kios: “Antrean pendaftaran sedang penuh” | 80 nomor menunggu didaftarkan (pasien pergi tanpa dilayani) | Batalkan nomor yang tidak hadir di halaman loket |
| Nomor menumpuk di loket padahal pasien tidak ada | Pasien mengambil nomor lalu pergi | Gunakan ikon **Batalkan** pada nomor tersebut |
| Loket: “Keluhan utama wajib diisi…” | Dipilih *Langsung ke pemeriksa* | Isi keluhan & alergi, atau ubah tujuan ke *Perawat* |
| Setelah memperbarui, tampilan lama / ikon hilang | Berkas lama tersimpan di browser | Tekan Ctrl+Shift+R |
| Menu Kasir tidak ada | Peran akun bukan Kasir/Loket/Admin | Ubah peran di menu Pengguna |
| Kasir: "Fitur kasir sedang dinonaktifkan atau belum dimigrasikan" | `migrasiKeV3` belum dijalankan, atau kasir dimatikan | Jalankan `migrasiKeV3`; cek *Pengaturan → Kasir & pembayaran* |
| Total tagihan Rp0 / tanpa konsultasi | Tarif belum diisi | *Master Data → Tarif & Tindakan*: isi tarif konsultasi poli tersebut |
| Obat bertanda "di luar master — harga Rp0" | Obat resep tidak ada di daftar obat Farmasi | Tambahkan obat di *Farmasi → Stok Obat*, atau tambah **biaya lain** di kasir |
| Tindakan tidak muncul di halaman dokter | Tarif kategori *Tindakan* belum ada / tidak berlaku di poli itu | Tambah di *Master Data → Tarif & Tindakan* |
| Pasien non-BPJS tidak muncul di kasir | Penjamin tercatat "BPJS…", atau kasir dinonaktifkan | Periksa jenis penjamin pasien pada pendaftaran |
| Obat tidak muncul di farmasi padahal dokter sudah selesai | Pasien non-BPJS belum **lunas** di kasir | Selesaikan pembayaran/penagihan di kasir |
| Ikon tampil sebagai teks | Font ikon Google belum termuat (offline) | Pastikan perangkat tersambung internet |
| Suara panggilan tidak keluar | Browser menunda suara sampai ada interaksi | Klik **Aktifkan Suara** di layar TV; pastikan volume & bahasa Indonesia tersedia di perangkat |
| Tombol unduh Excel gagal | Pustaka Excel dimuat dari internet | Pastikan koneksi internet; coba lagi |
| Sesi sering berakhir | Token berlaku 12 jam / akun diubah | Login ulang |
| "Server sedang sibuk" | Banyak tulis bersamaan | Coba lagi; sistem otomatis mencoba ulang tanpa menggandakan data |

---

## Glosarium singkat
**Piutang** = tagihan ke asuransi/perusahaan yang belum dibayar · **Tutup kas** = pencocokan uang tunai fisik dengan catatan sistem di akhir shift · **Repository** = folder proyek di GitHub · **Commit** = "foto" perubahan · **Push** = kirim ke GitHub · **Token (PAT)** = pengganti password untuk Git · **Web app URL** = alamat backend Apps Script · **RBAC** = pembagian hak akses per peran · **SOAP** = format catatan dokter (Subjektif, Objektif, Asesmen, Plan) · **TTV** = tanda-tanda vital · **ICD-10** = kode diagnosis internasional.
