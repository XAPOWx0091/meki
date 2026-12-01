let authMode = 'login';
let currentUser = null;
const TOKEN_KEY = 'warungotp_token';

// === GANTI INI SAMA URL BACKEND RAILWAY LU ===
// Contoh: https://warung-otp-xxx.up.railway.app
// Kalo frontend & backend jadi 1 di Railway, kosongin aja jadi ''
const API_BASE = "";

function apiUrl(path) {
  return API_BASE ? API_BASE + path : path;
}

function showAuth(mode) {
  authMode = mode;
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('dashboard').classList.add('hidden');
  document.getElementById('auth').classList.remove('hidden');
  document.getElementById('authTitle').textContent = mode === 'login' ? 'Login akun' : 'Buat akun baru';
  document.getElementById('authSub').textContent = mode === 'login' ? 'Masuk untuk lanjut ke dashboard.' : 'Daftar akun untuk mulai menggunakan platform.';
  document.getElementById('authSubmit').innerHTML = (mode === 'login' ? 'Masuk' : 'Daftar akun') + ' <span>↗</span>';
  document.getElementById('authExtra').classList.toggle('hidden', mode === 'login');
  document.getElementById('registerFields').classList.toggle('hidden', mode === 'login');
  document.getElementById('loginUserLabel').classList.toggle('hidden', mode === 'register');
  document.getElementById('authUser').classList.toggle('hidden', mode === 'register');
  document.getElementById('authUser').required = mode === 'login';
  ['authName', 'authUsername', 'authEmail', 'authConfirm'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.required = mode === 'register';
  });
  document.getElementById('authPass').minLength = 8;
  document.getElementById('authSwitch').innerHTML = mode === 'login' ? 'Belum punya akun? <a onclick="showAuth(\'register\')">Daftar sekarang</a>' : 'Sudah punya akun? <a onclick="showAuth(\'login\')">Login</a>';
}

function backLanding() {
  if (typeof stopTimers === 'function') stopTimers();
  localStorage.removeItem(TOKEN_KEY);
  currentUser = null;
  document.getElementById('auth').classList.add('hidden');
  document.getElementById('dashboard').classList.add('hidden');
  document.getElementById('landing').classList.remove('hidden');
}

async function submitAuth(e) {
  e.preventDefault();
  const submit = document.getElementById('authSubmit');
  submit.disabled = true;
  try {
    let payload;
    if (authMode === 'register') {
      const password = document.getElementById('authPass').value;
      if (password !== document.getElementById('authConfirm').value) { toast('Password dan konfirmasi tidak sama.'); return; }
      payload = { name: document.getElementById('authName').value, username: document.getElementById('authUsername').value, email: document.getElementById('authEmail').value, password };
    } else {
      payload = { usernameOrEmail: document.getElementById('authUser').value, password: document.getElementById('authPass').value };
    }
    // === FIX: pake API_BASE ===
    const res = await fetch(apiUrl(`/api/${authMode}`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({ message: 'Respons server tidak valid.' }));
    if (!res.ok) throw new Error(data.message || 'Permintaan gagal.');
    localStorage.setItem(TOKEN_KEY, data.token);
    currentUser = data.user;
    showDashboard(data.user);
    toast(authMode === 'register' ? 'Pendaftaran berhasil!' : 'Login berhasil!');
  } catch (err) {
    toast(err.message || 'Server tidak dapat dihubungi.');
  } finally { submit.disabled = false; }
}

function showDashboard(user) {
  currentUser = user;
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('auth').classList.add('hidden');
  document.getElementById('dashboard').classList.remove('hidden');
  const username = user.username || 'Member';
  document.getElementById('headerUsername').textContent = username;
  document.getElementById('profileName').textContent = user.name || username;
  document.getElementById('profileUsername').value = username;
  document.getElementById('profileEmail').value = user.email || '-';
  document.getElementById('profileAccountId').value = user.id || '-';
  document.getElementById('profileCreatedAt').value = user.createdAt ? new Date(user.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-';
  const hn = document.getElementById('homeName'); if (hn) hn.textContent = user.name || username;
  const h = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }));
  const g = document.getElementById('timeGreeting');
  if (g) g.textContent = h < 11 ? 'SELAMAT PAGI' : h < 15 ? 'SELAMAT SIANG' : h < 18 ? 'SELAMAT SORE' : 'SELAMAT MALAM';
  goPage('overview');
}

async function restoreSession() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try {
    // === FIX: pake API_BASE ===
    const res = await fetch(apiUrl('/api/me'), { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error('expired');
    const data = await res.json();
    showDashboard(data.user);
  } catch { localStorage.removeItem(TOKEN_KEY); }
}

function goPage(page) {
  document.querySelectorAll('.dash-view').forEach(v => v.classList.add('hidden'));
  const el = document.getElementById('view-' + page);
  if (el) el.classList.remove('hidden');
  document.querySelectorAll('.side-item[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  const labels = { overview: 'Dashboard', order: 'Order Nokos', active: 'Pesanan Aktif', history: 'Riwayat Pesanan', deposit: 'Deposit Saldo', deposits: 'Riwayat Deposit', profile: 'Profil Saya' };
  document.getElementById('crumb').textContent = labels[page] || page;
  document.getElementById('sidebar').classList.remove('open');
  onPageEnter(page);
}
function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open') }
function toggleMenu() { toast('Gunakan tombol Login atau Daftar untuk masuk.'); }
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => t.classList.remove('show'), 2700)
}


// ================= ORDER & DEPOSIT =================
const rupiah = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => { try { return new Date(d).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '-'; } };
const FINAL = ['received', 'cancelled', 'expired'];
const STATUS_LABEL = { waiting: 'Menunggu OTP', waitingcode: 'Menunggu kode', received: 'OTP masuk', cancelled: 'Dibatalkan', expired: 'Kedaluwarsa', pending: 'Menunggu bayar', success: 'Berhasil', failed: 'Gagal' };
const statusLabel = s => STATUS_LABEL[String(s || '').toLowerCase()] || s;
const emptyBox = (icon, title, text) => `<div class="empty-state"><div class="empty-icon">${icon}</div><b>${title}</b><p>${text}</p></div>`;

async function api(path, opts = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(apiUrl(path), { method: opts.method || 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (res.status === 401) { backLanding(); throw new Error('Sesi habis, silakan login lagi.'); }
  const data = await res.json().catch(() => ({ message: 'Respons server tidak valid.' }));
  if (!res.ok || data.success === false) { const e = new Error(data.message || 'Permintaan gagal.'); e.data = data; throw e; }
  return data;
}

function copyText(t) {
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('Disalin: ' + t), () => toast('Gagal menyalin.'));
  else toast('Salin manual: ' + t);
}

function setBalance(b) {
  document.getElementById('balanceAmount').textContent = rupiah(b);
  document.querySelectorAll('.balText').forEach(e => { e.textContent = rupiah(b); });
}
async function refreshBalance() { try { setBalance((await api('/api/balance')).balance); } catch (e) { } }

let activeTimer = null, cdTimer = null, depTimer = null, lastLive = {};
function stopTimers() {
  [activeTimer, cdTimer, depTimer].forEach(t => t && clearInterval(t));
  activeTimer = cdTimer = depTimer = null;
}
function onPageEnter(page) {
  stopTimers();
  if (page === 'overview') loadHome();
  else if (page === 'order') { refreshBalance(); loadServices(); }
  else if (page === 'active') startActive();
  else if (page === 'history') loadHistory();
  else if (page === 'deposit') { refreshBalance(); if (curDep && curDep.status === 'pending') { showDepositQr(); } else closeDepositQr(); }
  else if (page === 'deposits') loadDeposits();
}

// ---------- Order ----------
let allServices = [], offers = [], selService = null, selectedOfferIndex = -1, selectedRate = null;
const SERVICE_ICON = {
  whatsapp:'whatsapp', telegram:'telegram', instagram:'instagram', facebook:'facebook', tiktok:'tiktok', google:'google', gmail:'gmail', twitter:'x', discord:'discord',
  microsoft:'microsoft', amazon:'amazon', apple:'apple', uber:'uber', netflix:'netflix', snapchat:'snapchat', signal:'signal', reddit:'reddit', yahoo:'yahoo', roblox:'roblox'
};
function serviceSlug(s) {
  const n = String(s.name || '').toLowerCase();
  for (const [key, slug] of Object.entries(SERVICE_ICON)) if (n.includes(key)) return slug;
  return '';
}
function serviceIcon(s) {
  const slug = serviceSlug(s);
  return slug ? `<img loading="lazy" src="https://cdn.simpleicons.org/${slug}" alt="" onerror="this.style.display='none';this.parentNode.textContent='APP'">` : `<span>APP</span>`;
}
async function loadServices() {
  if (allServices.length) { filterServices(); return; }
  const grid = document.getElementById('serviceGrid');
  grid.innerHTML = '<div class="service-loading">Memuat daftar aplikasi…</div>';
  try { allServices = (await api('/api/otp/services')).data || []; filterServices(); }
  catch (e) { grid.innerHTML = '<div class="service-loading">Gagal memuat layanan. Coba refresh halaman.</div>'; toast(e.message); }
}
function filterServices() {
  const q = document.getElementById('svcSearch').value.trim().toLowerCase();
  const list = allServices.filter(s => !q || String(s.name || '').toLowerCase().includes(q) || String(s.code || '').toLowerCase().includes(q)).slice(0, 180);
  const grid = document.getElementById('serviceGrid');
  grid.innerHTML = list.map(s => `<button type="button" class="service-card ${selService && selService.id === String(s.code) ? 'selected' : ''}" onclick="chooseService('${esc(s.code)}')"><span class="service-logo">${serviceIcon(s)}</span><span class="service-name">${esc(s.name)}</span></button>`).join('') || '<div class="service-loading">Aplikasi tidak ditemukan.</div>';
}
function chooseService(code) {
  const s = allServices.find(x => String(x.code) === String(code));
  if (!s) return;
  selService = { id: String(s.code), name: s.name, icon: serviceIcon(s) };
  document.getElementById('svcSelect').innerHTML = `<option value="${esc(s.code)}" selected data-name="${esc(s.name)}">${esc(s.name)}</option>`;
  document.getElementById('summaryAppIcon').innerHTML = serviceIcon(s);
  document.getElementById('summaryAppName').textContent = s.name;
  document.getElementById('summaryCountry').textContent = 'Memuat negara…';
  selectedRate = null; selectedOfferIndex = -1; updateOrderSummary();
  document.getElementById('rateList').innerHTML = '<div class="rate-placeholder">Memuat daftar negara dan harga…</div>';
  document.getElementById('offerSelect').innerHTML = '<option>Memuat negara…</option>';
  document.getElementById('offerSelect').disabled = true;
  document.getElementById('buyBtn').disabled = true;
  document.getElementById('orderHint').textContent = 'Memuat daftar negara dan harga…';
  filterServices();
  onServiceChange();
}
async function onServiceChange() {
  if (!selService) {
    const opt = document.getElementById('svcSelect').selectedOptions[0];
    if (!opt || !opt.value) return;
    selService = { id: opt.value, name: opt.dataset.name || opt.textContent };
  }
  const off = document.getElementById('offerSelect');
  off.disabled = true; off.innerHTML = '<option>Memuat negara…</option>';
  document.getElementById('opWrap').classList.add('hidden');
  document.getElementById('buyBtn').disabled = true;
  try {
    const d = await api('/api/otp/countries?serviceId=' + encodeURIComponent(selService.id));
    offers = [];
    (d.data || []).forEach(c => (c.pricelist || []).forEach(o => { if (o.available && o.stock > 0) offers.push({ ...o, country: c.name, countryCode: c.code || c.countryCode || c.iso2 || '' }); }));
    offers.sort((a, b) => a.price - b.price);
    off.innerHTML = '<option value="">Pilih negara / server</option>' + offers.map((o, i) => `<option value="${i}">${esc(o.country)} · ${esc(o.label || '')} · ${rupiah(o.price)} · stok ${o.stock}</option>`).join('');
    off.disabled = !offers.length;
    document.getElementById('orderHint').textContent = offers.length ? 'Pilih negara, lalu pilih salah satu harga yang tersedia.' : 'Stok untuk layanan ini sedang kosong.';
    document.getElementById('rateList').innerHTML = '<div class="rate-placeholder">Pilih negara untuk melihat pilihan harga.</div>';
    document.getElementById('summaryCountry').textContent = 'Pilih negara';
  } catch (e) { off.innerHTML = '<option>Gagal memuat</option>'; document.getElementById('orderHint').textContent = e.message; }
}
function flagForCountry(name) {
  const flags = {Indonesia:'🇮🇩',Malaysia:'🇲🇾',Thailand:'🇹🇭',Vietnam:'🇻🇳',Philippines:'🇵🇭',India:'🇮🇳','United States':'🇺🇸',USA:'🇺🇸','United Kingdom':'🇬🇧',Brazil:'🇧🇷',Pakistan:'🇵🇰',Bangladesh:'🇧🇩',Russia:'🇷🇺',Turkey:'🇹🇷',Germany:'🇩🇪',France:'🇫🇷',Japan:'🇯🇵',China:'🇨🇳',Singapore:'🇸🇬'};
  return flags[name] || '🌐';
}
function onOfferChange() {
  const i = document.getElementById('offerSelect').value;
  const wrap = document.getElementById('opWrap'), opSel = document.getElementById('opSelect');
  if (i === '') { selectedRate = null; selectedOfferIndex = -1; document.getElementById('buyBtn').disabled = true; document.getElementById('rateList').innerHTML = '<div class="rate-placeholder">Pilih negara untuk melihat harga.</div>'; updateOrderSummary(); return; }
  selectedOfferIndex = Number(i);
  const o = offers[selectedOfferIndex];
  selectedRate = o;
  document.getElementById('summaryCountry').textContent = `${flagForCountry(o.country)} ${o.country}`;
  opSel.innerHTML = '<option value="any">Acak (any)</option>';
  if (o.hasOperators) {
    wrap.classList.remove('hidden');
    api('/api/otp/operators?offerId=' + encodeURIComponent(o.offerId)).then(d => { opSel.innerHTML = (d.data || ['any']).map(x => `<option value="${esc(x)}">${x === 'any' ? 'Acak (any)' : esc(x)}</option>`).join(''); }).catch(() => {});
  } else wrap.classList.add('hidden');
  document.getElementById('rateList').innerHTML = `<button type="button" class="rate-card selected" onclick="selectRate(${selectedOfferIndex})"><span class="rate-flag">${flagForCountry(o.country)}</span><span class="rate-info"><b>${rupiah(o.price)}</b><small>${esc(o.label || 'Harga tersedia')} · Stok ${Number(o.stock || 0).toLocaleString('id-ID')}</small></span><strong>Dipilih ✓</strong></button>`;
  document.getElementById('orderHint').textContent = `Harga per nomor ${rupiah(o.price)}. Pembelian minimal 5 nomor.`;
  document.getElementById('buyBtn').disabled = false;
  updateOrderSummary();
}
function selectRate(i) { selectedOfferIndex = i; selectedRate = offers[i]; onOfferChange(); }
function changeQty(delta) {
  const el = document.getElementById('orderQty');
  const n = Math.max(5, Math.min(20, (parseInt(el.value, 10) || 5) + delta));
  el.value = n; updateOrderSummary();
}
function setQty(n) { document.getElementById('orderQty').value = n; updateOrderSummary(); }
function updateOrderSummary() {
  const qty = Math.max(5, Math.min(20, parseInt(document.getElementById('orderQty').value, 10) || 5));
  document.getElementById('summaryQty').textContent = `${qty} nomor`;
  document.getElementById('summaryUnit').textContent = selectedRate ? rupiah(selectedRate.price) : '-';
  document.getElementById('summaryTotal').textContent = selectedRate ? rupiah(selectedRate.price * qty) : '-';
  const dk = document.getElementById('dockTotal'); if (dk) dk.textContent = selectedRate ? rupiah(selectedRate.price * qty) : '-';
  const dock = document.getElementById('buyDock'); if (dock) dock.classList.toggle('show', !!selectedRate);
  document.querySelectorAll('.qty-chips button').forEach(b => b.classList.toggle('on', Number(b.textContent) === qty));
}
document.addEventListener('input', e => { if (e.target && e.target.id === 'orderQty') updateOrderSummary(); });
async function buyNumber() {
  if (!selService || !selectedRate) return;
  const qty = Math.max(5, Math.min(20, parseInt(document.getElementById('orderQty').value, 10) || 5));
  if (qty < 5) { toast('Minimal pembelian 5 nomor.'); return; }
  const o = selectedRate;
  const total = Number(o.price) * qty;
  if (!confirm(`Beli ${qty} nomor ${selService.name} (${o.country}) dengan total ${rupiah(total)}? Nomor akan dibuat satu per satu.`)) return;
  const btn = document.getElementById('buyBtn');
  btn.disabled = true; btn.textContent = 'Memproses pesanan…';
  let completed = 0, lastBalance = null, errors = [];
  try {
    for (let n = 0; n < qty; n++) {
      try {
        const d = await api('/api/order', { method: 'POST', body: { serviceId: selService.id, serviceName: selService.name, offerId: o.offerId, operator: document.getElementById('opSelect').value } });
        completed++; lastBalance = d.balance;
      } catch (e) { errors.push(e.message); break; }
      btn.textContent = `Memproses ${completed}/${qty}…`;
    }
    if (lastBalance !== null) setBalance(lastBalance);
    if (completed) { toast(`${completed} dari ${qty} pesanan berhasil dibuat.`); goPage('active'); }
    if (errors.length) toast(`Berhasil ${completed}/${qty}. ${errors[0]}`);
    if (!completed && errors.length) toast(errors[0]);
  } finally { btn.disabled = !selectedRate; btn.textContent = 'Beli Nomor'; }
}

function orderRow(o) {
  const live = !FINAL.includes(o.status);
  const st = String(o.status || '').toLowerCase();
  const created = new Date(o.createdAt).getTime();
  const cancelAt = created + 5 * 60 * 1000;
  const cancelReady = Date.now() >= cancelAt;
  const otp = o.otpCode || '';
  return `<div class="order-live-card"><div class="order-live-top"><div><span class="order-live-kicker">${esc(o.service)} · ${esc(o.country)}</span><b class="order-live-number">${esc(o.phone || 'Nomor sedang diproses')}</b></div><span class="badge ${esc(st)}">${esc(statusLabel(o.status))}</span></div>
    <div class="order-live-meta"><span>Harga <b>${rupiah(o.price)}</b></span><span>Dibuat <b>${fmtDate(o.createdAt)}</b></span></div>
    ${otp ? `<div class="otp-result"><small>KODE OTP</small><div><strong>${esc(otp)}</strong><button class="btn primary sm" onclick="copyText('${esc(otp)}')">Salin OTP</button></div>${o.otpMsg ? `<p>${esc(o.otpMsg)}</p>` : ''}</div>` : `<div class="otp-wait"><span class="wait-dot"></span><div><b>Menunggu SMS / OTP</b><small>Tekan refresh untuk memeriksa kode terbaru.</small></div></div>`}
    ${live ? `<div class="order-live-actions"><button class="btn outline sm" onclick="refreshOneOrder('${esc(o.id)}')">↻ Refresh OTP</button>${cancelReady ? `<button class="btn danger sm" onclick="cancelOrder('${esc(o.id)}')">Batalkan Pesanan</button>` : `<span class="cancel-countdown" data-cancel-at="${cancelAt}">Batal tersedia ${Math.ceil((cancelAt-Date.now())/60000)} menit lagi</span>`}</div>` : ''}
    </div>`;
}
function tickCountdown() {
  document.querySelectorAll('[data-cancel-at]').forEach(el => { const left = Math.max(0, Math.ceil((Number(el.dataset.cancelAt) - Date.now()) / 60000)); el.textContent = left ? `Batal tersedia ${left} menit lagi` : 'Pembatalan tersedia'; });
  document.querySelectorAll('.cd').forEach(el => {
    const left = Math.max(0, Math.floor((Number(el.dataset.exp) - Date.now()) / 1000));
    el.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  });
}
async function refreshOneOrder(id) { try { const d = await api('/api/order/' + encodeURIComponent(id)); if (d.balance != null) setBalance(d.balance); if (d.order && d.order.status === 'received') toast('OTP berhasil diterima.'); pollActive(); } catch (e) { toast(e.message); } }

async function cancelOrder(id) {
  if (!confirm('Batalkan pesanan ini? Saldo kembali hanya jika masih dalam jendela refund dan OTP belum masuk.')) return;
  try { const d = await api('/api/order/' + encodeURIComponent(id) + '/cancel', { method: 'POST' }); setBalance(d.balance); toast(d.message || 'Pesanan dibatalkan.'); }
  catch (e) { toast(e.message); }
  pollActive();
}
async function pollActive() {
  try {
    const d = await api('/api/orders');
    const live = d.orders.filter(o => !FINAL.includes(o.status));
    const fresh = await Promise.all(live.map(o => api('/api/order/' + encodeURIComponent(o.id)).then(r => r.order).catch(() => o)));
    fresh.forEach(o => { if (lastLive[o.id] && o.status === 'received') toast('OTP masuk untuk ' + o.phone); });
    lastLive = {}; fresh.forEach(o => { if (!FINAL.includes(o.status)) lastLive[o.id] = true; });
    const recentDone = d.orders.filter(o => FINAL.includes(o.status)).slice(0, 3);
    const rows = fresh.concat(recentDone);
    document.getElementById('activeList').innerHTML = rows.length ? rows.map(orderRow).join('') : emptyBox('◷', 'Tidak ada pesanan aktif', 'Pesanan aktif akan tampil di sini setelah kamu membeli nomor.') + '<div style="text-align:center"><button class="btn primary" onclick="goPage(\'order\')">Buat order</button></div>';
    tickCountdown();
    refreshBalance();
  } catch (e) { }
}
function startActive() {
  document.getElementById('activeList').innerHTML = emptyBox('◷', 'Memuat…', 'Mengambil pesanan terbaru.');
  pollActive();
  activeTimer = setInterval(pollActive, 5000);
  cdTimer = setInterval(tickCountdown, 1000);
}
async function loadHistory() {
  const box = document.getElementById('historyList');
  box.innerHTML = emptyBox('▤', 'Memuat…', 'Mengambil riwayat pesanan.');
  try { const d = await api('/api/orders'); box.innerHTML = d.orders.length ? d.orders.map(orderRow).join('') : emptyBox('▤', 'Riwayat masih kosong', 'Pesanan yang kamu buat akan muncul di sini.'); tickCountdown(); }
  catch (e) { box.innerHTML = emptyBox('!', 'Gagal memuat', esc(e.message)); }
}
async function loadHome() {
  refreshBalance();
  const box = document.getElementById('homePending');
  if (!box) return;
  try {
    const d = await api('/api/orders');
    const liveAll = d.orders.filter(o => !FINAL.includes(o.status));
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('statActive', liveAll.length); setTxt('statTotal', d.orders.length);
    setTxt('statDone', d.orders.filter(o => String(o.status).toLowerCase() === 'received').length);
    const live = liveAll.slice(0, 3);
    box.innerHTML = live.length ? live.map(orderRow).join('') : emptyBox('🕊', 'Belum ada pesanan', 'Pesanan aktif dan status OTP akan muncul di sini.') + '<div style="text-align:center"><button class="btn primary" onclick="goPage(\'order\')">＋ Buat Pesanan</button></div>';
    tickCountdown();
  } catch (e) { }
}

// ---------- Deposit ----------
let curDep = null, depList = [];
let depCountdownTimer = null;
function setAmt(n) { document.getElementById('depAmount').value = n; }
async function createDeposit() {
  const amount = parseInt(document.getElementById('depAmount').value, 10);
  if (!amount || amount < 2000) { toast('Minimal deposit Rp2.000.'); return; }
  const btn = document.getElementById('depBtn');
  btn.disabled = true; btn.textContent = 'Membuat tagihan…';
  try {
    curDep = (await api('/api/deposit', { method: 'POST', body: { amount } })).deposit;
    showDepositQr();
  } catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = 'Buat Deposit'; }
}
function startDepositCountdown() {
  if (depCountdownTimer) clearInterval(depCountdownTimer);
  const tick = () => {
    if (!curDep) return;
    const left = Math.max(0, Math.ceil((new Date(curDep.expiredAt).getTime() - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, '0');
    const ss = String(left % 60).padStart(2, '0');
    const el = document.getElementById('depCountdown');
    if (el) el.textContent = `${mm}:${ss}`;
    if (left <= 0) {
      clearInterval(depCountdownTimer); depCountdownTimer = null;
      checkDeposit(true);
    }
  };
  tick();
  depCountdownTimer = setInterval(tick, 1000);
}
async function showDepositQr() {
  if (!curDep) return;
  document.getElementById('depForm').classList.add('hidden');
  document.getElementById('depQr').classList.remove('hidden');
  document.getElementById('depInfo').textContent = `ID: ${curDep.id}`;
  document.getElementById('depTotal').textContent = rupiah(curDep.total || curDep.amount);
  document.getElementById('depFee').textContent = rupiah(curDep.fee || 0);
  document.getElementById('depReceived').textContent = rupiah(curDep.amount);
  const img = document.getElementById('depQrImg'), fb = document.getElementById('depQrFallback');
  img.classList.add('hidden'); fb.classList.add('hidden');
  try {
    const res = await fetch(apiUrl('/api/deposit/' + encodeURIComponent(curDep.id) + '/qr'), { headers: { authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}` } });
    if (!res.ok) throw new Error('qr');
    if (img.dataset.objectUrl) URL.revokeObjectURL(img.dataset.objectUrl);
    img.dataset.objectUrl = URL.createObjectURL(await res.blob());
    img.src = img.dataset.objectUrl; img.classList.remove('hidden');
  } catch (e) {
    fb.textContent = 'Kode QR belum bisa dimuat. Silakan coba periksa kembali atau muat ulang pembayaran.';
    fb.classList.remove('hidden');
  }
  startDepositCountdown();
  if (depTimer) clearInterval(depTimer);
  depTimer = setInterval(checkDeposit, 5000);
}
function downloadDepositQr() {
  const img = document.getElementById('depQrImg');
  if (!img || img.classList.contains('hidden') || !img.src) { toast('QR belum tersedia untuk diunduh.'); return; }
  const a = document.createElement('a'); a.href = img.src; a.download = `QRIS-${curDep ? curDep.id : 'deposit'}.png`; a.click();
}
function closeDepositQr() {
  if (depTimer) { clearInterval(depTimer); depTimer = null; }
  if (depCountdownTimer) { clearInterval(depCountdownTimer); depCountdownTimer = null; }
  const f = document.getElementById('depForm'), q = document.getElementById('depQr');
  if (f) f.classList.remove('hidden');
  if (q) q.classList.add('hidden');
}
async function checkDeposit(fromTimeout = false) {
  if (!curDep) return;
  try {
    const d = await api('/api/deposit/' + encodeURIComponent(curDep.id));
    curDep = d.deposit; setBalance(d.balance);
    if (curDep.status === 'success') {
      toast('Deposit berhasil! Saldo bertambah ' + rupiah(curDep.amount));
      curDep = null; closeDepositQr();
    } else if (curDep.status !== 'pending') {
      toast('Deposit ' + statusLabel(curDep.status).toLowerCase() + '.');
      curDep = null; closeDepositQr();
    } else if (fromTimeout) {
      toast('Waktu pembayaran 18 menit telah habis.');
      curDep = null; closeDepositQr();
    }
  } catch (e) { if (fromTimeout) toast('Waktu pembayaran telah habis.'); }
}
async function cancelDeposit() {
  if (!curDep) return;
  if (!confirm('Batalkan deposit ini?')) return;
  try {
    const result = await api('/api/deposit/' + encodeURIComponent(curDep.id) + '/cancel', { method: 'POST' });
    curDep = result.deposit || null;
    toast('Deposit dibatalkan.');
    curDep = null; closeDepositQr();
  } catch (e) { toast(e.message || 'Gagal membatalkan deposit.'); }
}
async function loadDeposits() {
  const box = document.getElementById('depositList');
  box.innerHTML = emptyBox('▧', 'Memuat…', 'Mengambil riwayat deposit.');
  try {
    const d = await api('/api/deposits');
    depList = d.deposits; setBalance(d.balance);
    box.innerHTML = depList.length ? depList.map(x => `<div class="row-item"><div class="row-main"><b>${rupiah(x.amount)}</b><small>${fmtDate(x.createdAt)} · ID ${esc(x.id)}</small></div><div class="row-side"><span class="badge ${esc(x.status)}">${esc(statusLabel(x.status))}</span>${x.status === 'pending' ? `<button class="btn outline sm" onclick="openDeposit('${esc(x.id)}')">Bayar</button>` : ''}</div></div>`).join('') : emptyBox('▧', 'Belum ada deposit', 'Transaksi deposit akan tercatat di halaman ini.');
  } catch (e) { box.innerHTML = emptyBox('!', 'Gagal memuat', esc(e.message)); }
}
function openDeposit(id) { curDep = depList.find(x => x.id === id) || null; goPage('deposit'); }

document.addEventListener('DOMContentLoaded', restoreSession);

// ---------- Pengaturan situs (diatur dari Owner Panel): teks marquee + maintenance ----------
(async function applySiteSettings() {
  try {
    const r = await fetch(apiUrl('/api/public/settings'));
    if (!r.ok) return;
    const s = await r.json();
    if (s.marquee) document.querySelectorAll('.announce-group span').forEach(el => { el.textContent = s.marquee; });
    if (s.maintenance) {
      document.querySelectorAll('.announce').forEach(a => {
        const bar = document.createElement('div');
        bar.className = 'maint-bar';
        bar.textContent = '🛠 ' + (s.maintenanceMsg || 'Sistem sedang maintenance.');
        a.insertAdjacentElement('afterend', bar);
      });
    }
  } catch (e) { /* abaikan: pakai teks bawaan */ }
})();
