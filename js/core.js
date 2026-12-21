'use strict';
/* ============================================================
   ERM Klinik — inti frontend
   - api(): fetch ke GAS (text/plain, timeout, retry baca, reqId untuk tulis)
   - swr(): tampilkan cache dulu, segarkan di latar (gas-instant-ux-pro)
   - router hash, halaman "hidup" (tidak dibuang saat pindah menu)
   ============================================================ */

const App = { token: '', user: null, boot: null, pages: {}, order: [], current: '', pollKey: null, segar: {} };
const LS = 'erm:v1:';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function ic(name, cls) { return '<span class="ms' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + name + '</span>'; }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function todayStr() { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function fmtJam(s) { return s ? String(s).slice(11, 16) : ''; }
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function fmtTgl(s) { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Number(m[3]) + ' ' + BLN[Number(m[2]) - 1] + ' ' + m[1] : ''; }
function umurTeks(lahir) {
  const m = String(lahir || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const n = new Date(); let th = n.getFullYear() - Number(m[1]), bl = n.getMonth() + 1 - Number(m[2]);
  if (n.getDate() < Number(m[3])) bl--;
  if (bl < 0) { th--; bl += 12; }
  return th >= 2 ? th + ' th' : (th * 12 + bl) + ' bln';
}
function inisial(n) { return String(n || '?').split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase(); }
function rupiah(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
function nf(n) { return Number(n || 0).toLocaleString('id-ID'); }
function jkTeks(j) { return j === 'L' ? 'Laki-laki' : j === 'P' ? 'Perempuan' : ''; }
function debounce(fn, ms) { let t; return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(() => fn.apply(c, a), ms); }; }
function nameOfPoli(kode) { const p = ((App.boot || {}).poli || []).find(x => x.kode === kode); return p ? p.nama : kode; }

/* ---------- penyimpanan lokal per pengguna ----------
   Sesi & preferensi  -> localStorage   (tetap ada saat peramban ditutup, mis. login selama satu shift)
   Cache data ('u:...') -> sessionStorage (berisi nama/alergi/keluhan pasien & tagihan: HILANG saat tab ditutup) */
const Store = {
  _bk(k) { return k.indexOf('u:') === 0 ? sessionStorage : localStorage; },
  get(k, d) { try { const v = this._bk(k).getItem(LS + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) {
    const bk = this._bk(k);
    try { bk.setItem(LS + k, JSON.stringify(v)); }
    catch (e) { try { Object.keys(bk).filter(x => x.indexOf(LS + 'u:') === 0).forEach(x => bk.removeItem(x)); bk.setItem(LS + k, JSON.stringify(v)); } catch (e2) { /* tanpa cache */ } }
  },
  del(k) { try { this._bk(k).removeItem(LS + k); } catch (e) {} }
};
// Bersihkan sisa cache data versi lama yang dulu tersimpan permanen di localStorage (berisi data pasien)
try { Object.keys(localStorage).filter(x => x.indexOf(LS + 'u:') === 0).forEach(x => localStorage.removeItem(x)); } catch (e) {}
function userKey(k) { return 'u:' + (App.user ? App.user.username : 'anon') + ':' + k; }
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ':' + s.length; }

/* ---------- pengukur performa ---------- */
const Perf = {
  rows: [],
  add(action, total, server) { this.rows.push({ action, total, server: server == null ? null : server, net: server == null ? null : total - server }); if (this.rows.length > 200) this.rows.shift(); },
  table() { console.table(this.rows.slice(-30)); }
};

/* ---------- API ---------- */
const READ_ACTIONS = /^(bootstrap|batch|cariPasien|antrianList|perawatDetail|dokterDetail|riwayatLengkap|labList|labDetail|labMaster|farmasiList|farmasiDetail|obatList|dashboard|laporan|userList|layarList|configGet|kiosInfo|tarifList|kasirList|kasirDetail|piutangList|kasRingkasan|laporanKeuangan)$/;
// Bacaan yang boleh digabung otomatis jadi 1 panggilan "batch" bila terjadi hampir bersamaan (kiosInfo bukan bacaan murni di server)
const BATCHABLE = /^(antrianList|perawatDetail|dokterDetail|labList|labDetail|labMaster|farmasiList|farmasiDetail|obatList|dashboard|laporan|userList|layarList|configGet|tarifList|kasirList|kasirDetail|piutangList|kasRingkasan|laporanKeuangan)$/;
// Daftar yang dimuat halaman aktif: dibawa serta pada respons aksi tulis ("_sesudah") supaya tidak perlu panggilan muat-ulang.
const SESUDAH_HALAMAN = {
  pendaftaran: { key: 'antrian:semua', action: 'antrianList', data: {} },
  perawat: { key: 'antrian:perawat', action: 'antrianList', data: { tahap: 'Perawat' } },
  dokter: { key: 'antrian:dokter', action: 'antrianList', data: { tahap: 'Dokter' } },
  lab: { key: 'lab:list', action: 'labList', data: {} },
  farmasi: { key: 'farmasi:list', action: 'farmasiList', data: {} },
  kasir: { key: 'kasir:list', action: 'kasirList', data: {} }
};
const TANPA_SESUDAH = /^(login|gantiPassword|dokumen|ambilNomor)$/;
async function apiOnce(action, data, timeout, reqId, sesudah) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeout), t0 = performance.now();
  try {
    const res = await fetch(GAS_URL, { method: 'POST', redirect: 'follow', cache: 'no-store', signal: ctrl.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: App.token || '', reqId, data: data || {}, sesudah: sesudah || undefined }) });
    const text = await res.text();
    try { const j = JSON.parse(text); Perf.add(action, Math.round(performance.now() - t0), j.ms); return j; }
    catch (e) { return { success: false, network: true, retryable: res.status >= 500 || res.status === 429 || res.status === 200, message: 'Server membalas HTTP ' + res.status + ' (bukan JSON). Periksa GAS_URL dan deployment.' }; }
  } catch (err) {
    return { success: false, network: true, retryable: true, message: err.name === 'AbortError' ? 'Server terlalu lama merespons.' : 'Koneksi terputus.' };
  } finally { clearTimeout(timer); }
}
function waitOnline(ms) {
  return new Promise(r => { if (navigator.onLine !== false) return r(); const t = setTimeout(done, ms); function done() { clearTimeout(t); removeEventListener('online', done); r(); } addEventListener('online', done); });
}
async function apiLangsung(action, data, opt) {
  opt = opt || {};
  if (typeof GAS_URL === 'undefined' || !GAS_URL || /PASTE|XXXX/.test(GAS_URL)) return { success: false, message: 'GAS_URL belum diisi di js/config.js.' };
  const isRead = READ_ACTIONS.test(action);
  const reqId = isRead ? '' : (opt.reqId || (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random()));
  const spec = (!isRead && !TANPA_SESUDAH.test(action)) ? SESUDAH_HALAMAN[App.current] : null;   // daftar halaman aktif ikut dibawa
  const tries = isRead ? 3 : 2;
  let res;
  for (let i = 0; i < tries; i++) {
    if (i) { await new Promise(r => setTimeout(r, 1200 * i)); if (navigator.onLine === false) await waitOnline(15000); }
    res = await apiOnce(action, data, isRead ? (i ? 40000 : 25000) : 60000, reqId, spec ? [{ action: spec.action, data: spec.data }] : null);
    if (res.success || !(res.retryable || (res.data && res.data.retry))) break;
  }
  if (!res.success && res.data && res.data.code === 'AUTH' && App.token) onSessionExpired();
  if (spec && res.success && res.sesudah && res.sesudah[spec.action] && res.sesudah[spec.action].success) {
    const d = res.sesudah[spec.action].data;
    App.segar[userKey(spec.key)] = { t: Date.now(), h: hashStr(JSON.stringify(d)), data: d };      // dipakai swr() sekali, lalu dibuang
  }
  return res;
}
/** GET publik (layar TV, verifikasi) — tanpa token. */

/* ---------- antrean batch: bacaan yang datang berdekatan (<30 ms) digabung jadi SATU panggilan ---------- */
const _bq = []; let _bt = null;
function api(action, data, opt) {
  opt = opt || {};
  if (opt.batch === false || !BATCHABLE.test(action)) return apiLangsung(action, data, opt);
  return new Promise(resolve => { _bq.push({ action, data: data || {}, resolve }); if (!_bt) _bt = setTimeout(kirimAntrean, 30); });
}
async function kirimAntrean() {
  _bt = null;
  const q = _bq.splice(0, _bq.length), grup = [], sisa = [], ada = {};
  q.forEach(x => { if (!ada[x.action] && grup.length < 8) { ada[x.action] = 1; grup.push(x); } else sisa.push(x); });   // aksi sama dua kali -> kirim terpisah
  sisa.forEach(x => apiLangsung(x.action, x.data).then(x.resolve));
  if (grup.length === 1) { apiLangsung(grup[0].action, grup[0].data).then(grup[0].resolve); return; }
  const r = await apiLangsung('batch', { calls: grup.map(x => ({ action: x.action, data: x.data })) });
  grup.forEach(x => x.resolve(r.success ? (r.data[x.action] || { success: false, message: 'Tidak ada jawaban dari server.' }) : r));
}

async function apiGet(params, timeout) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeout || 20000);
  try {
    const res = await fetch(GAS_URL + '?' + new URLSearchParams(params).toString(), { redirect: 'follow', cache: 'no-store', signal: ctrl.signal });
    return JSON.parse(await res.text());
  } catch (e) { return { success: false, network: true, message: 'Tidak dapat terhubung ke server.' }; }
  finally { clearTimeout(timer); }
}
function warmUpServer() { try { fetch(GAS_URL + '?action=ping&t=' + Date.now(), { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); } catch (e) {} }

/** SWR: render(data, fromCache) maksimal 2x, hanya bila data berubah. */
async function swr(key, action, payload, render, opt) {
  opt = opt || {};
  const fresh = opt.fresh == null ? 20000 : opt.fresh, k = userKey(key);
  const sg = App.segar[k];                                   // data terbaru yang ikut pada respons aksi tulis barusan
  if (sg) {
    delete App.segar[k];
    if (Date.now() - sg.t < 6000) { Store.set(k, { t: Date.now(), h: sg.h, data: sg.data }); render(sg.data, false); return { success: true, data: sg.data, cached: true, segar: true }; }
  }
  const c = Store.get(k, null);
  if (c) render(c.data, true);
  if (c && !opt.force && Date.now() - c.t < fresh) return { success: true, data: c.data, cached: true };
  const res = await api(action, payload);
  if (res.success) {
    const h = hashStr(JSON.stringify(res.data));
    Store.set(k, { t: Date.now(), h: h, data: res.data });
    if (!c || c.h !== h || opt.always) render(res.data, false);
  } else if (!c && opt.onError) opt.onError(res);
  else if (c && !opt.silent) toast(res.message || 'Gagal menyegarkan data.', 'warn');
  return res;
}
function clearDataCache() { [sessionStorage, localStorage].forEach(bk => { try { Object.keys(bk).filter(x => x.indexOf(LS + 'u:') === 0).forEach(x => bk.removeItem(x)); } catch (e) {} }); }

/* ---------- polling hemat (hanya saat tab terlihat, melambat saat idle) ---------- */
const Activity = { at: Date.now(), last: {}, init() { ['pointerdown', 'keydown', 'wheel', 'touchstart', 'focus'].forEach(ev => addEventListener(ev, () => { this.at = Date.now(); }, { passive: true })); },
  idle() { return Date.now() - this.at > 120000; },
  due(key, activeMs, idleMs) { if (document.visibilityState !== 'visible') return false; if (Date.now() - (this.last[key] || 0) < (this.idle() ? idleMs : activeMs) - 500) return false; this.last[key] = Date.now(); return true; } };
const Poll = { fn: null, key: '', a: 15000, i: 60000, busy: false,
  set(key, fn, a, i) { this.key = key; this.fn = fn; this.a = a || 15000; this.i = i || 60000; Activity.last[key] = Date.now(); },
  clear() { this.fn = null; this.key = ''; },
  start() { setInterval(() => { if (!this.fn || this.busy || !Activity.due(this.key, this.a, this.i)) return; this.busy = true; Promise.resolve(this.fn()).catch(() => {}).finally(() => { this.busy = false; }); }, 1000); } };

/* ---------- toast & modal ---------- */
function toast(msg, type, ms) {
  const box = $('#toasts'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast t-' + (type || 'ok');
  el.setAttribute('role', 'status');
  el.innerHTML = ic(type === 'err' ? 'error' : type === 'warn' ? 'warning' : 'check_circle') + '<span>' + esc(msg) + '</span>';
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms || (type === 'err' ? 6000 : 3200));
}
let _modalEl = null;
function modal(opt) {
  closeModal();
  const el = document.createElement('div');
  el.className = 'modal-bg';
  el.innerHTML = '<div class="modal ' + (opt.wide ? 'wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opt.title || '') + '">' +
    '<div class="modal-h"><h3>' + esc(opt.title || '') + '</h3><button class="icon-btn" data-close aria-label="Tutup">' + ic('close') + '</button></div>' +
    '<div class="modal-b">' + (opt.body || '') + '</div>' +
    (opt.actions ? '<div class="modal-f">' + opt.actions.map((a, i) => '<button class="btn ' + (a.cls || 'btn-ghost') + '" data-act="' + i + '">' + (a.icon ? ic(a.icon) : '') + esc(a.label) + '</button>').join('') + '</div>' : '') + '</div>';
  document.body.appendChild(el);
  _modalEl = el;
  el.addEventListener('click', async e => {
    if (e.target === el || e.target.closest('[data-close]')) return closeModal();
    const b = e.target.closest('[data-act]');
    if (b) { const a = opt.actions[+b.dataset.act]; if (a.onClick) { b.disabled = true; try { const keep = await a.onClick(el, b); if (keep === false) b.disabled = false; else if (a.close !== false) closeModal(); } catch (err) { b.disabled = false; toast(err.message || 'Terjadi kesalahan', 'err'); } } else closeModal(); }
  });
  const f = el.querySelector('input,select,textarea,button.btn'); if (f && opt.focus !== false) setTimeout(() => f.focus(), 50);
  if (opt.onOpen) opt.onOpen(el);
  return el;
}
function closeModal() { if (_modalEl) { _modalEl.remove(); _modalEl = null; } }
function confirmDlg(msg, okLabel, danger) {
  return new Promise(res => modal({ title: 'Konfirmasi', body: '<p>' + esc(msg) + '</p>', actions: [
    { label: 'Batal', onClick: () => { res(false); } },
    { label: okLabel || 'Ya, lanjutkan', cls: danger ? 'btn-danger' : 'btn-primary', onClick: () => { res(true); } }] }));
}
/** Tombol async: nonaktif + spinner selama proses. */
async function busy(btn, fn) {
  if (!btn || btn.disabled) return;
  const html = btn.innerHTML; btn.disabled = true; btn.classList.add('is-busy');
  try { return await fn(); } finally { btn.disabled = false; btn.classList.remove('is-busy'); btn.innerHTML = html; }
}
function skeleton(n) { let s = ''; for (let i = 0; i < (n || 3); i++) s += '<div class="skeleton"></div>'; return s; }
function emptyBox(icon, teks, sub) { return '<div class="empty">' + ic(icon || 'inbox') + '<b>' + esc(teks) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>'; }
function retryBox(msg, action) { return '<div class="empty err">' + ic('cloud_off') + '<b>' + esc(msg || 'Gagal memuat data') + '</b><button class="btn btn-ghost btn-sm" data-retry="' + esc(action || '') + '">' + ic('refresh') + 'Coba lagi</button></div>'; }
function badge(teks, kind, icon) { return '<span class="badge b-' + (kind || 'mut') + '">' + (icon ? ic(icon) : '') + esc(teks) + '</span>'; }
function statusBadge(status) {
  const m = { Menunggu: ['warn', 'hourglass_top'], Dipanggil: ['info', 'volume_up'], Diproses: ['ok', 'stethoscope'], Dilewati: ['mut', 'skip_next'], Selesai: ['ok', 'check_circle'], Batal: ['mut', 'cancel'] };
  const x = m[status] || ['mut', 'info'];
  return badge(status, x[0], x[1]);
}
const TAHAP_LABEL = { Loket: 'Loket', Perawat: 'Perawat', Dokter: 'Dokter', Lab: 'Laboratorium', Kasir: 'Kasir', Farmasi: 'Farmasi', Selesai: 'Selesai' };
function accentOf(r) { if (r.prioritas) return 'rose'; if (r.tahap === 'Selesai') return 'emerald'; if (r.status === 'Diproses' || r.status === 'Dipanggil') return 'teal'; return 'amber'; }
function alergiChip(a) { return a ? '<span class="badge b-err" title="Riwayat alergi">' + ic('warning') + 'Alergi: ' + esc(a) + '</span>' : ''; }

/** PDF base64 dari server -> unduh/buka. */
function simpanPdf(res) {
  const d = res.data, bin = atob(d.base64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = d.nama; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function cetakDokumen(btn, data) {
  return busy(btn, async () => {
    toast('Membuat dokumen… (± 5–10 detik)', 'ok', 2500);
    const res = await api('dokumen', data);
    if (!res.success) { toast(res.message, 'err'); return; }
    simpanPdf(res); toast(res.message || 'Dokumen siap.', 'ok');
  });
}

/* ---------- halaman & router ---------- */
function registerPage(name, def) { App.pages[name] = Object.assign({ roles: null, nav: true, icon: 'circle' }, def); App.order.push(name); }
const ADMIN_ORDER = ['dashboard', 'pendaftaran', 'perawat', 'dokter', 'lab', 'kasir', 'farmasi', 'layar', 'master', 'pengguna', 'pengaturan'];
const DEFAULT_PAGE = { ADMIN: 'dashboard', LOKET: 'pendaftaran', PERAWAT: 'perawat', DOKTER: 'dokter', BIDAN: 'dokter', LAB: 'lab', KASIR: 'kasir', FARMASI: 'farmasi' };
function pagesFor(role) {
  const list = App.order.filter(n => { const p = App.pages[n]; return p.nav !== false && (role === 'ADMIN' || !p.roles || p.roles.indexOf(role) > -1); });
  return role === 'ADMIN' ? list.sort((a, b) => ADMIN_ORDER.indexOf(a) - ADMIN_ORDER.indexOf(b)) : list;
}
function canOpen(name) { const p = App.pages[name], r = App.user && App.user.peran; return !!p && !!r && (r === 'ADMIN' || !p.roles || p.roles.indexOf(r) > -1); }
function defaultPage() { const d = DEFAULT_PAGE[App.user.peran]; return canOpen(d) ? d : (pagesFor(App.user.peran)[0] || 'dashboard'); }
function go(name, param) { const h = '#/' + name + (param ? '/' + encodeURIComponent(param) : ''); if (location.hash === h) route(); else location.hash = h; }
function route() {
  if (!App.user) return;
  const parts = location.hash.replace(/^#\/?/, '').split('/'), name0 = parts[0];
  let name = canOpen(name0) ? name0 : defaultPage();
  if (name !== name0) { history.replaceState(null, '', '#/' + name); }
  const def = App.pages[name], param = parts[1] ? decodeURIComponent(parts[1]) : '';
  const host = $('#app');
  let el = $('.page[data-page="' + name + '"]', host);
  if (!el) { el = document.createElement('section'); el.className = 'page'; el.dataset.page = name; el.innerHTML = def.template(); host.appendChild(el); if (def.init) def.init(el); }
  $$('.page', host).forEach(p => { p.hidden = p !== el; });
  const prev = App.current && App.pages[App.current];
  if (prev && prev.hide && App.current !== name) prev.hide();
  App.current = name; Poll.clear();
  $$('.nav-link').forEach(a => a.classList.toggle('active', a.dataset.page === name));
  $('#page-title').textContent = def.title;
  document.title = def.title + ' — ERM Klinik';
  closeDrawer();
  def.show && def.show(el, param);
  window.scrollTo(0, 0);
}
function openDrawer() { document.body.classList.add('drawer-open'); }
function closeDrawer() { document.body.classList.remove('drawer-open'); }

function onSessionExpired() {
  if (!App.token) return;
  App.token = ''; Store.del('session'); clearDataCache();
  toast('Sesi berakhir. Silakan masuk lagi.', 'warn');
  showLogin();
}
function logout() {
  api('ping').catch(() => {});
  App.token = ''; Store.del('session'); clearDataCache(); App.user = null;
  $$('.page').forEach(p => p.remove()); App.current = '';
  showLogin();
}

/* ---------- tiket antrian & cetak ---------- */
function cetakHtml(html) {
  const a = $('#print-area'); a.innerHTML = html; document.body.classList.add('printing'); window.print();
  setTimeout(() => document.body.classList.remove('printing'), 500);
}
/** Tiket nomor antrian (kios & loket). d: {no_antrian, poli, ruang, waktu} */
function tiketKartu(d) {
  return '<div class="kartu-antrian" id="kartu-print"><div class="kartu-top"><span class="badge b-ok">' + ic('confirmation_number') + 'Nomor antrian Anda</span><small>' + esc(fmtTgl(d.waktu)) + ' ' + esc(fmtJam(d.waktu)) + ' WIB</small></div>' +
    '<div class="kartu-poli">' + esc(d.poli) + '</div><div class="kartu-no">' + esc(d.no_antrian) + '</div>' +
    '<p class="kartu-note">Silakan menunggu dan perhatikan layar antrian. Anda akan dipanggil ke loket pendaftaran. Simpan nomor ini sampai obat diterima.</p></div>';
}
