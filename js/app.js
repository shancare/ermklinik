'use strict';
/* ============================================================
   Pengendali aplikasi: login, kerangka, navigasi, profil
   ============================================================ */
const PERAN_NAMA = { ADMIN: 'Administrator', LOKET: 'Petugas Loket', PERAWAT: 'Perawat', DOKTER: 'Dokter', BIDAN: 'Bidan', LAB: 'Petugas Laboratorium', KASIR: 'Kasir', FARMASI: 'Apoteker / Farmasi' };

function showLogin() {
  $('#shell').hidden = true; $('#login').hidden = false; document.body.classList.remove('in-app');
  const u = $('#login [name="username"]'); u.value = Store.get('lastUser', '') || ''; $('#login [name="password"]').value = '';
  setTimeout(() => (u.value ? $('#login [name="password"]') : u).focus(), 50);
  warmUpServer();
}
function showApp() {
  $('#login').hidden = true; $('#shell').hidden = false; document.body.classList.add('in-app');
  const u = App.user, pages = pagesFor(u.peran);
  $('#sb-nav').innerHTML = pages.map(n => '<a href="#/' + n + '" class="nav-link" data-page="' + n + '">' + ic(App.pages[n].icon) + '<span>' + esc(App.pages[n].title) + '</span></a>').join('');
  const bn = pages.slice(0, 4);
  $('#bottomnav').innerHTML = bn.map(n => '<a href="#/' + n + '" class="nav-link" data-page="' + n + '">' + ic(App.pages[n].icon) + '<span>' + esc(App.pages[n].title.split(' ')[0]) + '</span></a>').join('') + '<button class="nav-link" id="bn-more" aria-label="Menu lainnya">' + ic('menu') + '<span>Menu</span></button>';
  $('#user-name').textContent = u.nama; $('#user-role').textContent = PERAN_NAMA[u.peran] || u.peran; $('#user-av').textContent = inisial(u.nama);
  $('#klinik-nama').textContent = (App.boot.klinik && App.boot.klinik.nama) || 'ERM Klinik';
  route();
}
function tampilkanProfil() {
  const u = App.user;
  modal({ title: 'Profil Pengguna', body: '<div class="prof"><div class="av lg">' + esc(inisial(u.nama)) + '</div><div><b>' + esc(u.nama) + '</b><small>' + esc(PERAN_NAMA[u.peran] || u.peran) + ' • @' + esc(u.username) + '</small></div></div>' +
    '<h4>Ganti password</h4><div class="field"><label>Password lama</label><input type="password" name="lama" autocomplete="current-password"></div><div class="field"><label>Password baru (min. 6 karakter)</label><input type="password" name="baru" autocomplete="new-password"></div>',
    actions: [{ label: 'Keluar', cls: 'btn-ghost', icon: 'logout', onClick: () => { logout(); } }, { label: 'Simpan Password', cls: 'btn-primary', icon: 'lock', close: false, onClick: async m => {
      const lama = $('[name="lama"]', m).value, baru = $('[name="baru"]', m).value;
      if (!lama || baru.length < 6) { toast('Isi password lama dan password baru (min. 6 karakter).', 'warn'); return false; }
      const r = await api('gantiPassword', { lama, baru }); if (!r.success) { toast(r.message, 'err'); return false; } toast(r.message); closeModal(); } }] });
}

async function mulaiLogin(e) {
  e.preventDefault();
  const f = e.target, btn = $('[type="submit"]', f), err = $('#login-err');
  err.hidden = true;
  const username = f.username.value.trim(), password = f.password.value;
  if (!username || !password) { err.textContent = 'Username dan password wajib diisi.'; err.hidden = false; return; }
  await busy(btn, async () => {
    btn.innerHTML = '<span class="spin"></span>Memeriksa…';
    const r = await api('login', { username, password });
    if (!r.success) { err.textContent = r.message || 'Gagal masuk.'; err.hidden = false; return; }
    App.token = r.data.token; App.user = r.data.user; App.boot = r.data.boot;
    Store.set('session', { token: App.token, user: App.user, boot: App.boot, t: Date.now() }); Store.set('lastUser', username);
    clearDataCache(); showApp();
  });
}

function bootApp() {
  Activity.init(); Poll.start();
  $('#login-form').addEventListener('submit', mulaiLogin);
  $('#show-pw').addEventListener('click', e => { const i = $('#login [name="password"]'); const t = i.type === 'password'; i.type = t ? 'text' : 'password'; e.currentTarget.innerHTML = ic(t ? 'visibility_off' : 'visibility'); });
  $('#user-chip').addEventListener('click', tampilkanProfil);
  $('#hamburger').addEventListener('click', openDrawer);
  $('#scrim').addEventListener('click', closeDrawer);
  $('#bottomnav').addEventListener('click', e => { if (e.target.closest('#bn-more')) openDrawer(); });
  $('#sb-nav').addEventListener('click', closeDrawer);
  addEventListener('hashchange', route);
  const net = () => { $('#offline').hidden = navigator.onLine !== false; };
  addEventListener('online', net); addEventListener('offline', net); net();
  const clk = () => { const d = new Date(); $('#top-clock').textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
  clk(); setInterval(clk, 30000);

  const s = Store.get('session', null);
  if (s && s.token && s.user && s.boot) {
    App.token = s.token; App.user = s.user; App.boot = s.boot;
    showApp();                                     // tampil seketika dari cache
    api('bootstrap').then(r => {                   // validasi sesi di latar
      if (r.success) { App.user = r.data.user; App.boot = r.data.boot; Store.set('session', { token: App.token, user: App.user, boot: App.boot, t: Date.now() }); $('#klinik-nama').textContent = App.boot.klinik.nama; }
    });
  } else showLogin();
  warmUpServer();
}

(function init() {
  const q = new URLSearchParams(location.search);
  if (q.has('layar')) return startTV(q.get('layar') || '');
  if (q.has('kiosk')) return startKios(q.get('kiosk') || '', q.get('cetak') === '1');
  if (q.has('verifikasi')) return showVerifikasi(q.get('verifikasi') || '');
  bootApp();
})();
