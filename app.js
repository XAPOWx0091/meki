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
  document.getElementById('authSubmit').innerHTML = (mode === 'login' ? 'MASUK' : 'DAFTAR AKUN') + ' →';
  { const hl = document.getElementById('authHeadline'); if (hl) hl.innerHTML = mode === 'register' ? 'BUAT AKUN<br>SEKARANG!' : 'MASUK<br>DULU YUK!'; }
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
  if ((page === 'order' || page === 'deposit' || page === 'smm') && typeof maintOf === 'function' && maintOf(page)) { showMaint(maintOf(page)); return; }
  document.querySelectorAll('.dash-view').forEach(v => v.classList.add('hidden'));
  const el = document.getElementById('view-' + page);
  if (el) el.classList.remove('hidden');
  document.querySelectorAll('.side-item[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  const labels = { overview: 'Dashboard', smm: 'Suntik Sosmed', order: 'Order Nokos', active: 'Pesanan Aktif', history: 'Riwayat Pesanan', deposit: 'Deposit Saldo', deposits: 'Riwayat Deposit', profile: 'Profil Saya', notif: 'Notifikasi', leaderboard: 'Leaderboard' };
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
  if (res.status === 503) showMaint(data.message || 'Sedang maintenance. Coba lagi nanti.');
  if (!res.ok || data.success === false) { const e = new Error(data.message || 'Permintaan gagal.'); e.data = data; throw e; }
  return data;
}

function copyText(t) {
  const el = (window.event && window.event.currentTarget) || null;
  const done = () => {
    toast('Disalin: ' + t);
    try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) { }
    if (el && el.tagName === 'BUTTON' && !el.dataset.copying) {
      const old = el.textContent; el.dataset.copying = '1'; el.textContent = 'Tersalin ✓';
      setTimeout(() => { el.textContent = old; delete el.dataset.copying; }, 1400);
    }
  };
  const fallback = () => {
    try {
      const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      const ok = document.execCommand('copy'); document.body.removeChild(ta);
      ok ? done() : toast('Salin manual: ' + t);
    } catch (e) { toast('Salin manual: ' + t); }
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fallback);
  else fallback();
}

let _balShown = null;
function paintBalance(v) {
  const t = rupiah(v);
  const a = document.getElementById('balanceAmount'); if (a) a.textContent = t;
  document.querySelectorAll('.balText').forEach(e => { e.textContent = t; });
}
function setBalance(b) {
  const to = Number(b) || 0, from = _balShown == null ? to : _balShown;
  _balShown = to;
  if (from === to || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) { paintBalance(to); return; }
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / 600); paintBalance(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
async function refreshBalance() { try { setBalance((await api('/api/balance')).balance); } catch (e) { } }

let activeTimer = null, cdTimer = null, depTimer = null, lastLive = {};
function stopTimers() {
  [activeTimer, cdTimer, depTimer].forEach(t => t && clearInterval(t));
  activeTimer = cdTimer = depTimer = null;
}
function onPageEnter(page) {
  stopTimers();
  if (page === 'overview') { loadHome(); loadHomeLb(); }
  else if (page === 'order') { refreshBalance(); loadServices(); }
  else if (page === 'active') startActive();
  else if (page === 'history') loadHistory();
  else if (page === 'deposit') { refreshBalance(); if (curDep && curDep.status === 'pending') { showDepositQr(); } else closeDepositQr(); }
  else if (page === 'deposits') loadDeposits();
  else if (page === 'notif') renderNotifs();
  else if (page === 'smm') smmInit();
  else if (page === 'leaderboard') loadLeaderboard();
}

// ---------- Order ----------
let allServices = [], countries = [], selService = null, selectedRate = null, openCountry = null, qty = 1;
const SERVICE_ICON = {
  whatsapp:'whatsapp', telegram:'telegram', instagram:'instagram', facebook:'facebook', tiktok:'tiktok', google:'google', gmail:'gmail', twitter:'x', discord:'discord',
  microsoft:'microsoft', amazon:'amazon', apple:'apple', uber:'uber', netflix:'netflix', snapchat:'snapchat', signal:'signal', reddit:'reddit', yahoo:'yahoo', roblox:'roblox'
};
function serviceSlug(s) {
  const n = String(s.name || '').toLowerCase();
  for (const [key, slug] of Object.entries(SERVICE_ICON)) if (n.includes(key)) return slug;
  return '';
}
const MORE_ICONS = { shopee:'shopee', tokopedia:'tokopedia', gojek:'gojek', grab:'grab', line:'line', viber:'viber', wechat:'wechat', paypal:'paypal', steam:'steam', spotify:'spotify', openai:'openai', chatgpt:'openai', youtube:'youtube', linkedin:'linkedin', pinterest:'pinterest', twitch:'twitch', github:'github', binance:'binance', tinder:'tinder', lazada:'lazada', bukalapak:'bukalapak', olx:'olx', badoo:'badoo', tiktok:'tiktok', x:'x' };
function initials(n) { const w = String(n || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : (w[0] || '')[1] || '')).toUpperCase(); }
function hueOf(n) { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
const APP_SLUGS = Object.keys(window.APP_ICONS || {});
const APP_ALIAS = { twitter:'x', chatgpt:'openai', gpt:'openai', wa:'whatsapp', ig:'instagram', fb:'facebook', tele:'telegram', weixin:'wechat', qq:'tencentqq', douyin:'tiktok', kakao:'kakaotalk', aliexpress:'aliexpress', alibaba:'alibabadotcom', weibo:'sinaweibo', yt:'youtube', ps:'playstation', riot:'riotgames', valorant:'riotgames', battlenet:'battledotnet', blizzard:'battledotnet', epic:'epicgames' };
const BRAND_BG = { tokopedia:'#42B549', yahoo:'#6001D2', lazada:'#0F146D', microsoft:'#00A4EF', olx:'#002F34', skype:'#00AFF0', bumble:'#F5B800', grindr:'#F5B800', bolt:'#34D186', yandex:'#FC3F1D', xbox:'#107C10', minecraft:'#62B47A', truecaller:'#0099FF', ovo:'#4C2A86', dana:'#118EEA', gopay:'#00AED6', linkaja:'#E82529', shopeepay:'#EE4D2D', mercari:'#FF0211', vinted:'#09B1BA', depop:'#FF2300', deezer:'#A238FF', skrill:'#862165', booking:'#003580', bybit:'#F7A600' };
function slugFor(name) {
  const n = String(name || '').toLowerCase(); const toks = n.split(/[^a-z0-9]+/).filter(Boolean); const c = toks.join('');
  if (!c) return '';
  for (const [k, v] of Object.entries(APP_ALIAS)) if (toks.includes(k) || c === k) return v;
  for (const s of APP_SLUGS) { if (s.length <= 4 ? toks.includes(s) : c.includes(s)) return s; }
  return '';
}
function brandBg(name) { const c = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, ''); for (const [k, v] of Object.entries(BRAND_BG)) if (c.includes(k)) return v; return ''; }
function serviceIcon(s) {
  const n = s.name || s.serviceName || s.code || '';
  let slug = slugFor(n) || slugFor(s.code);
  if (!slug) slug = serviceSlug(s);
  if (!slug) { const k = String(n).toLowerCase(); for (const [key, v] of Object.entries(MORE_ICONS)) if (k.includes(key)) { slug = v; break; } }
  const alt = s.logo && /^https?:/.test(s.logo) ? s.logo : (slug ? `https://cdn.simpleicons.org/${slug}` : '');
  const bg = brandBg(n);
  const fb = `<span class="logo-fb" style="--h:${hueOf(n)}${bg ? `;background:${bg};color:#fff` : ''}">${esc(initials(n))}</span>`;
  const local = slug && window.APP_ICONS && window.APP_ICONS[slug] ? window.APP_ICONS[slug] : '';
  const src = local || alt;
  return src ? `<img loading="lazy" src="${esc(src)}" alt="${esc(n)}" data-alt="${local ? esc(alt) : ''}" onerror="if(this.dataset.alt&&!this.dataset.t){this.dataset.t=1;this.src=this.dataset.alt}else{this.outerHTML=this.dataset.fb}" data-fb='${fb.replace(/'/g, '&#39;')}'>` : fb;
}
function orderLogo(o) { return serviceIcon({ name: o.service, logo: o.logo }); }
function togglePass() { const p = document.getElementById('authPass'); p.type = p.type === 'password' ? 'text' : 'password'; }
const myOrders = {};
async function loadServices() {
  if (allServices.length) { filterServices(); return; }
  const grid = document.getElementById('serviceGrid');
  grid.innerHTML = Array.from({ length: 12 }, () => '<div class="service-card skel"><span class="service-logo skel-box"></span><span class="skel-line"></span></div>').join('');
  try { allServices = (await api('/api/otp/services')).data || []; filterServices(); }
  catch (e) { grid.innerHTML = '<div class="service-loading">Gagal memuat layanan. Coba refresh halaman.</div>'; toast(e.message); }
}
const FAV_KEY = 'warungotp_favs';
const POPULAR = ['whatsapp', 'telegram', 'google', 'instagram', 'facebook', 'tiktok', 'gmail', 'twitter', 'shopee', 'discord'];
function getFavs() { try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch (e) { return new Set(); } }
function toggleFav(code) {
  const f = getFavs(); code = String(code);
  if (f.has(code)) f.delete(code); else f.add(code);
  try { localStorage.setItem(FAV_KEY, JSON.stringify([...f])); } catch (e) { }
  filterServices();
}
function svcRank(s, favs) {
  if (favs.has(String(s.code))) return 0;
  const n = String(s.name || '').toLowerCase();
  const i = POPULAR.findIndex(p => n.includes(p));
  return i < 0 ? 100 : 1 + i;
}
function filterServices() {
  const q = document.getElementById('svcSearch').value.trim().toLowerCase();
  const favs = getFavs();
  const list = allServices
    .filter(s => !q || String(s.name || '').toLowerCase().includes(q) || String(s.code || '').toLowerCase().includes(q))
    .map((s, i) => ({ s, i, r: svcRank(s, favs) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(x => x.s).slice(0, 180);
  const grid = document.getElementById('serviceGrid');
  grid.innerHTML = list.map(s => { const fav = favs.has(String(s.code)); return `<button type="button" class="service-card ${selService && selService.id === String(s.code) ? 'selected' : ''}" onclick="chooseService('${esc(s.code)}')"><span class="fav-star ${fav ? 'on' : ''}" role="button" aria-label="Favorit" title="${fav ? 'Hapus dari favorit' : 'Tandai favorit'}" onclick="event.stopPropagation();toggleFav('${esc(s.code)}')">★</span><span class="service-logo">${serviceIcon(s)}</span><span class="service-name">${esc(s.name)}</span></button>`; }).join('') || '<div class="service-loading">Aplikasi tidak ditemukan.</div>';
}
function chooseService(code) {
  const s = allServices.find(x => String(x.code) === String(code));
  if (!s) return;
  selService = { id: String(s.code), name: s.name, icon: serviceIcon(s) };
  document.getElementById('summaryAppIcon').innerHTML = serviceIcon(s);
  document.getElementById('summaryAppName').textContent = s.name;
  document.getElementById('summaryCountry').textContent = 'Pilih negara';
  selectedRate = null; openCountry = null; countries = [];
  document.getElementById('countrySearch').value = '';
  updateOrderSummary(); filterServices(); loadCountries();
}
async function loadCountries() {
  const box = document.getElementById('countryList');
  box.innerHTML = Array.from({ length: 6 }, () => '<div class="country-item skel-row"><span class="skel-box"></span><span class="skel-line"></span></div>').join('');
  try {
    const d = await api('/api/otp/countries?serviceId=' + encodeURIComponent(selService.id));
    countries = (d.data || []).map(c => {
      const list = (c.pricelist || []).filter(o => o.available && o.stock > 0).sort((a, b) => a.price - b.price);
      return { name: c.name, iso: c.isoCode, stock: Number(c.stockTotal) || list.reduce((t, o) => t + Number(o.stock || 0), 0), pricelist: list };
    }).filter(c => c.pricelist.length);
    renderCountries();
  } catch (e) { box.innerHTML = '<div class="rate-placeholder">Gagal memuat negara. ' + esc(e.message) + '</div>'; }
}
const COUNTRY_ISO = {"afghanistan":"af","albania":"al","algeria":"dz","andorra":"ad","angola":"ao","antiguaandbarbuda":"ag","argentina":"ar","armenia":"am","australia":"au","austria":"at","azerbaijan":"az","bahamas":"bs","bahrain":"bh","bangladesh":"bd","barbados":"bb","belarus":"by","belgium":"be","belize":"bz","benin":"bj","bhutan":"bt","bolivia":"bo","bosniaandherzegovina":"ba","botswana":"bw","brazil":"br","brunei":"bn","bulgaria":"bg","burkinafaso":"bf","burundi":"bi","capeverde":"cv","caboverde":"cv","cambodia":"kh","cameroon":"cm","canada":"ca","centralafricanrepublic":"cf","chad":"td","chile":"cl","china":"cn","colombia":"co","comoros":"km","congo":"cg","drcongo":"cd","democraticrepublicofthecongo":"cd","congodrc":"cd","congokinshasa":"cd","republicofthecongo":"cg","costarica":"cr","ivorycoast":"ci","cotedivoire":"ci","croatia":"hr","cuba":"cu","cyprus":"cy","czechrepublic":"cz","czechia":"cz","denmark":"dk","djibouti":"dj","dominica":"dm","dominicanrepublic":"do","ecuador":"ec","egypt":"eg","elsalvador":"sv","equatorialguinea":"gq","eritrea":"er","estonia":"ee","eswatini":"sz","swaziland":"sz","ethiopia":"et","fiji":"fj","finland":"fi","france":"fr","gabon":"ga","gambia":"gm","georgia":"ge","germany":"de","ghana":"gh","greece":"gr","grenada":"gd","guatemala":"gt","guinea":"gn","guineabissau":"gw","guyana":"gy","haiti":"ht","honduras":"hn","hongkong":"hk","hungary":"hu","iceland":"is","india":"in","indonesia":"id","iran":"ir","iraq":"iq","ireland":"ie","israel":"il","italy":"it","jamaica":"jm","japan":"jp","jordan":"jo","kazakhstan":"kz","kenya":"ke","kiribati":"ki","kosovo":"xk","kuwait":"kw","kyrgyzstan":"kg","laos":"la","laopeoplesdemocraticrepublic":"la","latvia":"lv","lebanon":"lb","lesotho":"ls","liberia":"lr","libya":"ly","liechtenstein":"li","lithuania":"lt","luxembourg":"lu","macau":"mo","macao":"mo","madagascar":"mg","malawi":"mw","malaysia":"my","maldives":"mv","mali":"ml","malta":"mt","marshallislands":"mh","mauritania":"mr","mauritius":"mu","mexico":"mx","micronesia":"fm","moldova":"md","monaco":"mc","mongolia":"mn","montenegro":"me","morocco":"ma","mozambique":"mz","myanmar":"mm","burma":"mm","namibia":"na","nauru":"nr","nepal":"np","netherlands":"nl","newzealand":"nz","nicaragua":"ni","niger":"ne","nigeria":"ng","northkorea":"kp","northmacedonia":"mk","macedonia":"mk","norway":"no","oman":"om","pakistan":"pk","palau":"pw","palestine":"ps","panama":"pa","papuanewguinea":"pg","paraguay":"py","peru":"pe","philippines":"ph","poland":"pl","portugal":"pt","puertorico":"pr","qatar":"qa","romania":"ro","russia":"ru","russianfederation":"ru","rwanda":"rw","saintkittsandnevis":"kn","saintlucia":"lc","saintvincentandthegrenadines":"vc","samoa":"ws","sanmarino":"sm","saotomeandprincipe":"st","saudiarabia":"sa","senegal":"sn","serbia":"rs","seychelles":"sc","sierraleone":"sl","singapore":"sg","slovakia":"sk","slovenia":"si","solomonislands":"sb","somalia":"so","southafrica":"za","southkorea":"kr","korea":"kr","republicofkorea":"kr","southsudan":"ss","spain":"es","srilanka":"lk","sudan":"sd","suriname":"sr","sweden":"se","switzerland":"ch","syria":"sy","taiwan":"tw","tajikistan":"tj","tanzania":"tz","thailand":"th","timorleste":"tl","easttimor":"tl","togo":"tg","tonga":"to","trinidadandtobago":"tt","tunisia":"tn","turkey":"tr","turkiye":"tr","turkmenistan":"tm","tuvalu":"tv","uganda":"ug","ukraine":"ua","unitedarabemirates":"ae","uae":"ae","unitedkingdom":"gb","uk":"gb","england":"gb","greatbritain":"gb","unitedstates":"us","usa":"us","unitedstatesofamerica":"us","america":"us","uruguay":"uy","uzbekistan":"uz","vanuatu":"vu","vatican":"va","venezuela":"ve","vietnam":"vn","yemen":"ye","zambia":"zm","zimbabwe":"zw","greenland":"gl","guadeloupe":"gp","martinique":"mq","reunion":"re","frenchguiana":"gf","newcaledonia":"nc","frenchpolynesia":"pf","guam":"gu","caymanislands":"ky","bermuda":"bm","aruba":"aw","curacao":"cw","gibraltar":"gi","jersey":"je","guernsey":"gg","isleofman":"im","faroeislands":"fo","alandislands":"ax","anguilla":"ai","bonaire":"bq","cookislands":"ck","falklandislands":"fk","montserrat":"ms","turksandcaicosislands":"tc","britishvirginislands":"vg","usvirginislands":"vi","mayotte":"yt","westernsahara":"eh","sintmaarten":"sx","saintmartin":"mf","saintpierreandmiquelon":"pm","sainthelena":"sh","wallisandfutuna":"wf","americansamoa":"as","northernmarianaislands":"mp","saintbarthelemy":"bl","britishindianoceanterritory":"io","tokelau":"tk","niue":"nu","norfolkisland":"nf","christmasisland":"cx","cocosislands":"cc","southgeorgia":"gs","ascensionisland":"ac"};
const _normName = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function isoOf(name, iso) {
  iso = String(iso || '').trim().toLowerCase();
  if (/^[a-z]{2}$/.test(iso)) return iso;
  return COUNTRY_ISO[_normName(name)] || '';
}
// Bendera pakai gambar (emoji bendera tidak tampil di Windows). Cadangan: emoji, lalu 🌐.
function flagForCountry(name, iso) {
  const c = isoOf(name, iso);
  if (!c) return '<span class="flagimg flag-fb">🌐</span>';
  const emoji = String.fromCodePoint(...[...c.toUpperCase()].map(ch => 127397 + ch.charCodeAt(0)));
  return `<img class="flagimg" loading="lazy" alt="${c.toUpperCase()}" src="https://flagcdn.com/w40/${c}.png" srcset="https://flagcdn.com/w80/${c}.png 2x" onerror="this.outerHTML='<span class=&quot;flagimg flag-fb&quot;>${emoji}</span>'">`;
}
function renderCountries() {
  const box = document.getElementById('countryList');
  if (!selService) return;
  const q = document.getElementById('countrySearch').value.trim().toLowerCase();
  const rows = countries.map((c, i) => ({ c, i })).filter(x => !q || x.c.name.toLowerCase().includes(q));
  box.innerHTML = rows.map(({ c, i }) => {
    const sel = openCountry === i, best = c.pricelist[0];
    const offers = sel && c.pricelist.length > 1 ? `<div class="offB">${c.pricelist.map((o, j) => `<button type="button" class="${(selOffer || 0) === j ? 'on' : ''}" onclick="event.stopPropagation();pickOffer(${i},${j})">${rupiah(o.price)}${o.label ? ' · ' + esc(o.label) : ''}</button>`).join('')}</div>` : '';
    const opHtml = sel && selectedRate && (selectedRate.hasOperators || forceOps) ? `<div class="opB" onclick="event.stopPropagation()"><small>OPERATOR</small><div>${opState.loading ? '<span class="opl">Memuat operator…</span>' : `<button type="button" class="${selOperator === 'any' ? 'on' : ''}" onclick="pickOperator('any')">ACAK</button>` + opState.list.map(op => { const off = op.available === false || op.stock === 0; return `<button type="button" class="${selOperator === op.id ? 'on' : ''}" ${off ? 'disabled' : ''} onclick="pickOperator('${esc(op.id).replace(/'/g, '')}')">${esc(op.name).toUpperCase()}${op.stock != null ? ' · ' + op.stock : ''}</button>`; }).join('')}</div></div>` : '';
    return `<div class="cB ${sel ? 'sel' : ''}" onclick="pickCountry(${i})"><div class="cBr"><span class="flag">${flagForCountry(c.name, c.iso)}</span><span class="ct"><b>${esc(c.name)}</b><small>STOK ${c.stock.toLocaleString('id-ID')}</small></span><span class="pz">${rupiah(best.price)}</span></div>${offers}${opHtml}</div>`;
  }).join('') || '<div class="rate-placeholder">Negara tidak ditemukan.</div>';
}
let forceOps = false, selOffer = 0, selOperator = 'any', opState = { offerId: null, loading: false, list: [] };
async function loadOperators() {
  const o = selectedRate;
  selOperator = 'any';
  if (!o || !(o.hasOperators || forceOps)) { opState = { offerId: null, loading: false, list: [] }; return; }
  const oid = o.offerId; opState = { offerId: oid, loading: true, list: [] }; renderCountries();
  try {
    const d = await api('/api/otp/operators?offerId=' + encodeURIComponent(oid));
    let raw = d.data; if (raw && !Array.isArray(raw)) raw = raw.operators || raw.list || [];
    const list = (raw || []).map(x => typeof x === 'string' ? { id: x, name: x } : { id: String(x.operator || x.id || x.code || x.name || ''), name: String(x.name || x.label || x.operator || x.id || x.code || ''), stock: x.stock, available: x.available }).filter(x => x.id && x.id !== 'any');
    if (opState.offerId === oid) { opState = { offerId: oid, loading: false, list }; const first = list.find(x => x.available !== false && x.stock !== 0); if (selOperator === 'any' && first) selOperator = first.id; }
  } catch (e) { if (opState.offerId === oid) opState = { offerId: oid, loading: false, list: [] }; }
  renderCountries();
}
function pickOperator(id) { selOperator = id; renderCountries(); }
function pickCountry(i) {
  if (openCountry === i) { openCountry = null; selectedRate = null; selOffer = 0; }
  else { openCountry = i; selOffer = 0; const c = countries[i]; selectedRate = { ...c.pricelist[0], country: c.name }; document.getElementById('summaryCountry').innerHTML = `${flagForCountry(c.name, c.iso)} ${esc(c.name)}`; }
  renderCountries(); updateOrderSummary(); loadOperators();
}
function pickOffer(i, j) { const c = countries[i]; selOffer = j; selectedRate = { ...c.pricelist[j], country: c.name }; renderCountries(); updateOrderSummary(); loadOperators(); }
function buySelected() {
  { const m = maintOf('order'); if (m) { showMaint(m); return; } }
  if (!selService || !selectedRate) { toast('Pilih negara dulu.'); return; }
  confirmBuy();
}
function updateBuyBar() {
  const b = document.getElementById('buyBar'); if (!b) return;
  const on = !!(selService && selectedRate);
  b.classList.toggle('hidden', !on);
  if (on) document.getElementById('buyTotal').textContent = rupiah(selectedRate.price * qty);
}
function setQty(n) {
  qty = n;
  document.querySelectorAll('#qtyChips button').forEach((b, k) => b.classList.toggle('on', k + 1 === n));
  updateOrderSummary();
}
function updateOrderSummary() {
  document.getElementById('summaryQty').textContent = `${qty} nomor`;
  document.getElementById('summaryUnit').textContent = selectedRate ? rupiah(selectedRate.price) : '-';
  document.getElementById('summaryTotal').textContent = selectedRate ? rupiah(selectedRate.price * qty) : '-';
  updateBuyBar();
}
function askBuy(i, j) {
  { const m = maintOf('order'); if (m) { showMaint(m); return; } }
  const c = countries[i], o = c.pricelist[j];
  selectedRate = { ...o, country: c.name };
  document.getElementById('summaryCountry').innerHTML = `${flagForCountry(c.name, c.iso)} ${esc(c.name)}`;
  updateOrderSummary();
  confirmBuy();
}
let buying = false;
let returnToOrderOnRefund = false;
async function confirmBuy() {
  { const m = maintOf('order'); if (m) { showMaint(m); return; } }
  if (buying || !selService || !selectedRate) return;
  const o = selectedRate, n = qty, operator = (o_hasOp(selectedRate) ? (selOperator || 'any') : 'any');
  buying = true;
  let completed = 0, lastBalance = null, err = null;
  try {
    for (let k = 0; k < n; k++) {
      toast(`Memproses pesanan ${k + 1}/${n}…`);
      try {
        const d = await api('/api/order', { method: 'POST', body: { serviceId: selService.id, serviceName: selService.name, offerId: o.offerId, operator } });
        completed++; lastBalance = d.balance; if (d.order) myOrders[d.order.id] = d.order;
      } catch (e) {
        err = e.message;
        if (operator === 'any' && /operator/i.test(String(e.message || ''))) { forceOps = true; loadOperators(); err = 'Pilih operator dulu, lalu tekan BELI SEKARANG lagi.'; }
        if (e.data && e.data.balance != null) setBalance(e.data.balance);
        else await refreshBalance();
        break;
      }
    }
    if (lastBalance !== null) setBalance(lastBalance);
    if (completed) { returnToOrderOnRefund = true; toast(err ? `Berhasil ${completed}/${n}. ${err}` : `${completed} pesanan berhasil dibuat.`); goPage('active'); }
    else if (err) toast(err);
  } finally { buying = false; }
}

const ICO_COPY = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/></svg>';
const DONE_KEY = 'warungotp_done';
const doneSet = () => { try { return JSON.parse(localStorage.getItem(DONE_KEY) || '[]'); } catch (e) { return []; } };
function dismissOrder(id) { try { const d = doneSet(); if (!d.includes(id)) d.push(id); localStorage.setItem(DONE_KEY, JSON.stringify(d.slice(-200))); } catch (e) {} pollActive(); }
function rebuy(name) {
  goPage('order');
  let tries = 0;
  const t = setInterval(() => {
    const s = (typeof allServices !== 'undefined' ? allServices : []).find(x => String(x.name).toLowerCase() === String(name).toLowerCase());
    if (s) { clearInterval(t); chooseService(s.code); } else if (++tries > 25) clearInterval(t);
  }, 200);
}
const fmtCd = ms => { const t = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
function orderRow(o) {
  const st = String(o.status || '').toLowerCase();
  const live = !FINAL.includes(st);
  const cancelAt = new Date(o.createdAt).getTime() + 5 * 60 * 1000;
  const cancelReady = Date.now() >= cancelAt;
  const otp = o.otpCode || '';
  const exp = o.expiredAt ? new Date(o.expiredAt).getTime() : 0;
  const idq = esc(o.id), svc = esc(o.service);
  const phone = o.phone ? `<b class="oc-phone copyable" onclick="copyText('${esc(o.phone)}')">${esc(o.phone)}</b><button class="oc-copy" onclick="copyText('${esc(o.phone)}')" aria-label="Salin nomor">${ICO_COPY}</button>` : '<b class="oc-phone">Nomor diproses…</b>';
  const topRight = live && exp ? `<span class="oc-timer cd" data-exp="${exp}">--:--</span>` : `<span class="oc-badge ${esc(st)}">${st === 'received' ? '✔ Diterima' : esc(statusLabel(st))}</span>`;
  let right = `<b class="oc-price">${rupiah(o.price)}</b>`;
  let note = '';
  if (otp) right += `<span class="oc-otp"><b class="copyable" onclick="copyText('${esc(otp)}')">${esc(otp)}</b><button class="oc-copy" onclick="copyText('${esc(otp)}')" aria-label="Salin OTP">${ICO_COPY}</button></span>`;
  else if (live) note = '<p class="oc-note">Menunggu kode OTP masuk...</p>';
  else note = `<p class="oc-note">${st === 'expired' ? 'Pesanan kedaluwarsa' : 'Pesanan dibatalkan'}${o.refunded ? ' · saldo dikembalikan' : ''}</p>`;
  let actions;
  if (st === 'received') actions = `<button class="oc-btn" onclick="copyText('${esc(otp)}')">${ICO_COPY} Salin OTP</button><button class="oc-btn ok" onclick="dismissOrder('${idq}')">✔ Selesai</button>`;
  else if (live) actions = `<button class="oc-btn" onclick="rebuy('${svc}')">＋ Beli Lagi</button>${cancelReady ? `<button class="oc-btn warn" onclick="cancelOrder('${idq}')">Batalkan</button>` : `<span class="oc-cancel" data-cancel-at="${cancelAt}">⏳ Batal (${fmtCd(cancelAt - Date.now())})</span>`}`;
  else actions = `<button class="oc-btn" onclick="rebuy('${svc}')">＋ Beli Lagi</button>`;
  return `<div class="oc st-${esc(st)}"><div class="oc-top"><div class="oc-num">${flagForCountry(o.country, '')} ${phone}</div>${topRight}</div><span class="oc-chip">${esc(String(o.country || '').toUpperCase())}</span><div class="oc-box"><div class="oc-row"><div class="oc-app"><span class="ol-logo">${orderLogo(o)}</span><b>${svc}</b></div><div class="oc-right">${right}</div></div>${note}</div><div class="oc-actions">${actions}</div></div>`;
}
function tickCountdown() {
  document.querySelectorAll('[data-cancel-at]').forEach(el => { const ms = Number(el.dataset.cancelAt) - Date.now(); el.textContent = ms > 0 ? `⏳ Batal (${fmtCd(ms)})` : '⏳ Segera bisa dibatalkan'; });
  document.querySelectorAll('.cd').forEach(el => {
    const left = Math.max(0, Math.floor((Number(el.dataset.exp) - Date.now()) / 1000));
    el.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  });
}
async function refreshOneOrder(id) { try { const d = await api('/api/order/' + encodeURIComponent(id)); if (d.balance != null) setBalance(d.balance); if (d.order && d.order.status === 'received') { toast('OTP berhasil diterima.'); otpAlert(); } pollActive(); } catch (e) { toast(e.message); } }

async function cancelOrder(id) {
  if (!confirm('Batalkan pesanan ini? Saldo kembali hanya jika masih dalam jendela refund dan OTP belum masuk.')) return;
  try { const d = await api('/api/order/' + encodeURIComponent(id) + '/cancel', { method: 'POST' }); setBalance(d.balance); toast(d.message || 'Pesanan dibatalkan.'); }
  catch (e) { toast(e.message); }
  pollActive();
}
async function pollActive() {
  try {
    let server = [];
    try { server = (await api('/api/orders')).orders || []; } catch (e) { if (!Object.keys(myOrders).length) throw e; }
    const map = {}; server.forEach(o => { map[o.id] = o; });
    Object.values(myOrders).forEach(o => { if (!map[o.id]) map[o.id] = o; });
    const all = Object.values(map).sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt));
    const live = all.filter(o => !FINAL.includes(o.status));
    const fresh = await Promise.all(live.map(o => api('/api/order/' + encodeURIComponent(o.id)).then(r => r.order).catch(() => o)));
    fresh.forEach(o => { myOrders[o.id] = o; if (lastLive[o.id] && o.status === 'received') { toast('OTP masuk untuk ' + o.phone); otpAlert(); } });
    lastLive = {}; fresh.forEach(o => { if (!FINAL.includes(o.status)) lastLive[o.id] = true; });
    const _dn = doneSet(); const recentDone = all.filter(o => FINAL.includes(o.status) && !_dn.includes(o.id)).slice(0, 5);
    if (returnToOrderOnRefund && !fresh.length && recentDone.some(o => o.status === 'expired' && o.refunded)) {
      returnToOrderOnRefund = false; toast('OTP tidak masuk. Pesanan berakhir dan saldo sudah dikembalikan.'); goPage('order'); return;
    }
    if (fresh.some(o => o.status === 'received')) returnToOrderOnRefund = false;
    const rows = fresh.concat(recentDone);
    document.getElementById('activeList').innerHTML = rows.length ? rows.map(orderRow).join('') : emptyBox('◷', 'Tidak ada pesanan aktif', 'Pesanan aktif akan tampil di sini setelah kamu membeli nomor.') + '<div style="text-align:center"><button class="btn primary" onclick="goPage(\'order\')">Buat order</button></div>';
    tickCountdown(); refreshBalance();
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
  refreshBalance(); renderPopular(); updateNotifBadge();
  const box = document.getElementById('homePending');
  if (!box) return;
  try {
    const d = await api('/api/orders');
    const liveAll = d.orders.filter(o => !FINAL.includes(o.status));
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('statActive', liveAll.length); setTxt('statTotal', d.orders.filter(o => String(o.status).toLowerCase() === 'received').length);
    setTxt('statDone', d.orders.filter(o => String(o.status).toLowerCase() === 'received').length);
    const live = liveAll.slice(0, 3);
    box.innerHTML = live.length ? live.map(orderRow).join('') : emptyBox('📭', 'Belum ada pesanan', 'Pesanan aktif dan status OTP akan muncul di sini.') + '<div style="text-align:center"><button class="btn primary" onclick="goPage(\'order\')">＋ Buat Pesanan</button></div>';
    tickCountdown();
  } catch (e) { }
}

// ---------- Deposit ----------
let curDep = null, depList = [];
let depCountdownTimer = null;
const _digits = s => parseInt(String(s || '').replace(/\D/g, ''), 10) || 0;
function setAmt(n) { document.getElementById('depAmount').value = n.toLocaleString('id-ID'); updateDepPreview(); }
function updateDepPreview() {
  const el = document.getElementById('depAmount'); const n = _digits(el.value);
  const sel = pos => pos; el.value = n ? n.toLocaleString('id-ID') : '';
  document.querySelectorAll('#depPresets button').forEach(b => b.classList.toggle('on', _digits(b.textContent) === n && n > 0));
  let ratio = null; try { ratio = parseFloat(localStorage.getItem('warungotp_feeratio')); } catch (e) { }
  document.getElementById('dpNom').textContent = rupiah(n);
  if (ratio >= 0 && n) { const fee = Math.round(n * ratio); document.getElementById('dpFee').textContent = '≈ ' + rupiah(fee); document.getElementById('dpTot').textContent = '≈ ' + rupiah(n + fee); }
  else { document.getElementById('dpFee').textContent = 'Otomatis'; document.getElementById('dpTot').textContent = rupiah(n); }
}
async function createDeposit() {
  { const m = maintOf('deposit'); if (m) { showMaint(m); return; } }
  const amount = _digits(document.getElementById('depAmount').value);
  if (!amount || amount < 1500) { toast('Minimal deposit Rp1.500.'); return; }
  const btn = document.getElementById('depBtn');
  btn.disabled = true; btn.textContent = 'MEMBUAT TAGIHAN…';
  try {
    curDep = (await api('/api/deposit', { method: 'POST', body: { amount } })).deposit;
    try { if (curDep && curDep.amount && curDep.fee != null) localStorage.setItem('warungotp_feeratio', String(curDep.fee / curDep.amount)); } catch (e) { }
    showDepositQr();
  } catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = 'LANJUTKAN PEMBAYARAN →'; }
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
let SITE = {};
function maintOf(kind) {
  if (SITE.maintenance) return SITE.maintenanceMsg || 'Sistem sedang maintenance.';
  if (kind === 'smm' && SITE.maintenanceSmm) return 'Suntik Sosmed sedang maintenance. Coba lagi nanti.';
  if (kind === 'order' && SITE.maintenanceOrder) return SITE.maintenanceOrderMsg || 'Order sedang maintenance.';
  if (kind === 'deposit' && SITE.maintenanceDeposit) return SITE.maintenanceDepositMsg || 'Deposit sedang maintenance.';
  return '';
}
function applyMaint() {
  document.body.classList.toggle('maint-order', !!maintOf('order'));
  document.body.classList.toggle('maint-deposit', !!maintOf('deposit'));
  [['order', 'view-order'], ['deposit', 'view-deposit']].forEach(([k, id]) => {
    const v = document.getElementById(id); if (!v) return;
    let b = v.querySelector(':scope > .maint-bar[data-k]'); const m = maintOf(k);
    if (m) { if (!b) { b = document.createElement('div'); b.className = 'maint-bar'; b.dataset.k = k; v.insertBefore(b, v.firstChild); } b.textContent = '🛠 ' + m; }
    else if (b) b.remove();
  });
  document.querySelectorAll('.maint-bar[data-g]').forEach(x => x.remove());
  if (SITE.maintenance) document.querySelectorAll('.announce').forEach(a => {
    const bar = document.createElement('div'); bar.className = 'maint-bar'; bar.dataset.g = '1';
    bar.textContent = '🛠 ' + (SITE.maintenanceMsg || 'Sistem sedang maintenance.'); a.insertAdjacentElement('afterend', bar);
  });
}
async function applySiteSettings() {
  try {
    const r = await fetch(apiUrl('/api/public/settings?t=' + Date.now()), { cache: 'no-store' });
    if (!r.ok) return;
    const s = await r.json(); SITE = s; applyColors(s);
    ['communityCard', 'communityPop'].forEach(id => { const el = document.getElementById(id); if (!el) return; if (s.communityUrl) { el.href = s.communityUrl; el.classList.remove('hidden'); } else el.classList.add('hidden'); });
    if (s.marquee) document.querySelectorAll('.announce-group span').forEach(el => { el.textContent = s.marquee; });
    applyMaint();
    const cur = document.querySelector('.dash-view:not(.hidden)'); // kalau sedang di halaman yang baru saja ditutup, tendang keluar
    if (cur && ((cur.id === 'view-order' && maintOf('order')) || (cur.id === 'view-deposit' && maintOf('deposit')))) { showMaint(maintOf(cur.id === 'view-order' ? 'order' : 'deposit')); goPage('overview'); }
  } catch (e) { /* abaikan: pakai teks bawaan */ }
}
applySiteSettings(); setInterval(applySiteSettings, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) applySiteSettings(); });

/* Popup kanal resmi */
const INFO_POP_KEY = 'warungotp_infopop_hide';
function closeInfoPop() {
  const pop = document.getElementById('infoPop');
  if (!pop) return;
  try { if (document.getElementById('infoPopSkip').checked) localStorage.setItem(INFO_POP_KEY, '1'); } catch {}
  pop.classList.add('hidden');
}
document.addEventListener('DOMContentLoaded', () => {
  const pop = document.getElementById('infoPop');
  if (!pop) return;
  let hide = false;
  try { hide = localStorage.getItem(INFO_POP_KEY) === '1'; } catch {}
  if (hide) pop.classList.add('hidden'); else pop.classList.remove('hidden');
  pop.addEventListener('click', e => { if (e.target === pop) closeInfoPop(); });
});


// ---------- Suara & getar saat OTP masuk ----------
const SOUND_KEY = 'warungotp_sound';
let _ac = null;
function soundOn() { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch (e) { return true; } }
function unlockAudio() {
  try {
    if (!_ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) _ac = new C(); }
    if (_ac && _ac.state === 'suspended') _ac.resume();
  } catch (e) { }
}
['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, unlockAudio, { passive: true }));
function otpAlert() {
  if (!soundOn()) return;
  try { if (navigator.vibrate) navigator.vibrate([180, 80, 180]); } catch (e) { }
  try {
    unlockAudio(); if (!_ac) return;
    const t = _ac.currentTime;
    [[880, 0], [1175, 0.16]].forEach(([f, d]) => {
      const o = _ac.createOscillator(), g = _ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.3);
      o.connect(g); g.connect(_ac.destination); o.start(t + d); o.stop(t + d + 0.32);
    });
  } catch (e) { }
}
function toggleSound(on) {
  try { localStorage.setItem(SOUND_KEY, on ? '1' : '0'); } catch (e) { }
  if (on) { unlockAudio(); otpAlert(); }
}

// ---------- Mode gelap ----------
const THEME_KEY = 'warungotp_theme';
function applyTheme(t) {
  if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark'); else document.documentElement.removeAttribute('data-theme');
  const b = document.getElementById('themeBtn'); if (b) { b.textContent = t === 'dark' ? '☀️' : '🌙'; b.setAttribute('aria-label', t === 'dark' ? 'Mode terang' : 'Mode gelap'); }
}
function toggleTheme() {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, next); } catch (e) { }
  applyTheme(next);
}

// ---------- Statistik landing page ----------
function fmtStat(n) { n = Number(n) || 0; return n >= 1000 ? (Math.floor(n / 100) / 10).toLocaleString('id-ID') + 'rb+' : n.toLocaleString('id-ID'); }
async function loadLiveStats() {
  try {
    const r = await fetch(apiUrl('/api/public-stats'));
    if (!r.ok) return;
    const d = await r.json();
    if (!(d.orders > 0 || d.members > 0)) return;
    document.getElementById('lsOrders').textContent = fmtStat(d.orders);
    document.getElementById('lsMembers').textContent = fmtStat(d.members);
    document.getElementById('liveStats').classList.remove('hidden');
  } catch (e) { }
}

document.addEventListener('DOMContentLoaded', () => {
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  const ps = document.getElementById('prefSound'); if (ps) ps.checked = soundOn();
  loadLiveStats();
});

function toggleSupport(force) { const p = document.getElementById('supportPop'); if (p) p.classList.toggle('hidden', force === false ? true : undefined); }
document.addEventListener('click', ev => { if (!ev.target.closest('#supportWrap')) toggleSupport(false); });

/* ===== Beranda: aplikasi populer ===== */
function renderPopular() {
  const box = document.getElementById('popApps'); if (!box || box.dataset.ok) return;
  box.dataset.ok = '1';
  box.innerHTML = ['WhatsApp', 'Telegram', 'Google', 'Instagram'].map(n => `<button type="button" class="pi2" onclick="rebuy('${n}')">${serviceIcon({ name: n })}<b>${n}</b></button>`).join('');
}
/* ===== Notifikasi ===== */
const NOTIF_KEY = 'warungotp_notif_seen';
let NOTIFS = [], notifFilter = 'all';
const notifSeen = () => { try { const v = localStorage.getItem(NOTIF_KEY); if (v) return Number(v); localStorage.setItem(NOTIF_KEY, String(Date.now())); return Date.now(); } catch (e) { return Date.now(); } };
function timeAgo(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'Baru saja'; if (s < 3600) return Math.floor(s / 60) + ' menit lalu'; if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
  return fmtDate(new Date(ts).toISOString());
}
function dayLabel(ts) {
  const d = new Date(ts), n = new Date(), y = new Date(Date.now() - 86400000);
  if (d.toDateString() === n.toDateString()) return 'HARI INI'; if (d.toDateString() === y.toDateString()) return 'KEMARIN';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase();
}
async function buildNotifs() {
  let orders = [], deps = [];
  try { orders = (await api('/api/orders')).orders || []; } catch (e) { }
  try { deps = (await api('/api/deposits')).deposits || []; } catch (e) { }
  const items = [];
  orders.forEach(o => {
    const st = String(o.status).toLowerCase(), t = new Date(o.createdAt).getTime();
    if (st === 'received') items.push({ id: 'o' + o.id, t, k: 'otp', o });
    else if (st === 'cancelled' || st === 'expired') items.push({ id: 'c' + o.id, t, k: 'saldo', o, st });
  });
  deps.forEach(d => { if (d.credited) items.push({ id: 'd' + d.id, t: new Date(d.createdAt).getTime(), k: 'saldo', d }); });
  items.sort((x, y) => y.t - x.t);
  NOTIFS = items.slice(0, 60);
  return NOTIFS;
}
async function updateNotifBadge() {
  const el = document.getElementById('notifBadge'); if (!el || !localStorage.getItem(TOKEN_KEY)) return;
  try {
    const items = await buildNotifs(); const seen = notifSeen();
    const n = items.filter(i => i.t > seen).length;
    el.textContent = n > 9 ? '9+' : String(n); el.classList.toggle('hidden', n === 0);
  } catch (e) { }
}
function notifHtml(i, seen) {
  const un = i.t > seen ? ' un' : '';
  const tm = `<div class="tm">${timeAgo(i.t)}</div>`;
  const ic = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
  if (i.k === 'otp') {
    const o = i.o, otp = esc(o.otpCode || '');
    return `<div class="nt${un}"><div class="lg"><div class="tile">${serviceIcon({ name: o.service })}</div>${flagForCountry(o.country, '')}</div><div class="tx"><b>OTP masuk</b><p>${esc(o.service)} · ${esc(o.country)}<br>${esc(o.phone || '')} ${otp ? `<span class="cod" onclick="copyText('${otp}')">${otp}</span>` : ''}</p>${tm}</div></div>`;
  }
  if (i.o) {
    const o = i.o;
    return `<div class="nt${un}"><div class="lg"><div class="tile">${serviceIcon({ name: o.service })}</div>${flagForCountry(o.country, '')}</div><div class="tx"><b>${i.st === 'expired' ? 'Pesanan kedaluwarsa' : 'Pesanan dibatalkan'}</b><p>${esc(o.service)} · ${esc(o.country)}.${o.refunded ? ` Saldo <strong>${rupiah(o.price)}</strong> dikembalikan.` : ''}</p>${tm}</div></div>`;
  }
  return `<div class="nt${un}"><div class="ib" style="background:#DCFCE7;color:#15803D">${ic('<path d="M3 7a2 2 0 012-2h13v4"/><path d="M3 7v11a2 2 0 002 2h14a1 1 0 001-1v-9a1 1 0 00-1-1H5a2 2 0 01-2-2z"/><circle cx="16" cy="14" r="1.2"/>')}</div><div class="tx"><b>Deposit berhasil</b><p>Saldo bertambah <strong>${rupiah(i.d.amount)}</strong> via QRIS.</p>${tm}</div></div>`;
}
function paintNotifs(seen) {
  const box = document.getElementById('notifList'); if (!box) return;
  document.querySelectorAll('#notifPills button').forEach(b => b.classList.toggle('on', b.dataset.f === notifFilter));
  const ic = '<svg viewBox="0 0 24 24"><path d="M3 11v2a1 1 0 001 1h3l8 4V6L7 10H4a1 1 0 00-1 1z"/><path d="M19 9a4 4 0 010 6"/></svg>';
  const info = (typeof SITE !== 'undefined' && SITE.marquee) ? `<div class="nt"><div class="ib" style="background:#E8F0FF;color:#1D4ED8">${ic}</div><div class="tx"><b>Pengumuman admin</b><p>${esc(SITE.marquee)}</p></div></div>` : '';
  const list = NOTIFS.filter(i => notifFilter === 'all' || i.k === notifFilter);
  let html = '', last = '';
  if ((notifFilter === 'all' || notifFilter === 'info') && info) html += info;
  if (notifFilter !== 'info') list.forEach(i => { const d = dayLabel(i.t); if (d !== last) { html += `<div class="v6-day">${d}</div>`; last = d; } html += notifHtml(i, seen); });
  box.innerHTML = html || emptyBox('🔔', 'Belum ada notifikasi', 'OTP masuk, saldo, dan info akan muncul di sini.');
}
function setNotifFilter(f) { notifFilter = f; paintNotifs(notifSeen()); }
async function renderNotifs() {
  const seen = notifSeen();
  await buildNotifs();
  const n = NOTIFS.filter(i => i.t > seen).length;
  const sub = document.getElementById('notifSub'); if (sub) sub.textContent = n ? `${n} belum dibaca` : 'Semua sudah dibaca';
  paintNotifs(seen);
  markNotifRead(true);
}
function markNotifRead(silent) {
  try { localStorage.setItem(NOTIF_KEY, String(Date.now())); } catch (e) { }
  const el = document.getElementById('notifBadge'); if (el) el.classList.add('hidden');
  if (silent !== true) { const sub = document.getElementById('notifSub'); if (sub) sub.textContent = 'Semua sudah dibaca'; paintNotifs(Date.now()); }
}
setInterval(() => { if (localStorage.getItem(TOKEN_KEY)) updateNotifBadge(); }, 60000);

function showMaint(msg) {
  let p = document.getElementById('maintPop');
  if (!p) {
    p = document.createElement('div'); p.id = 'maintPop'; p.className = 'maint-pop';
    p.innerHTML = '<div class="maint-card" role="dialog" aria-modal="true"><div class="maint-ic">🛠</div><h3>Sedang Maintenance</h3><p id="maintTxt"></p><button type="button" id="maintOk">Mengerti</button></div>';
    document.body.appendChild(p);
    p.addEventListener('click', e => { if (e.target === p || e.target.id === 'maintOk') p.classList.remove('show'); });
  }
  document.getElementById('maintTxt').textContent = msg || 'Fitur ini sedang maintenance. Coba lagi nanti.';
  p.classList.add('show');
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { }
}

// ================= LEADERBOARD (Top Deposit & Top Order) =================
let lbType = 'deposit', lbPeriod = 'month';
const lbMedal = r => r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : String(r);
const lbShort = n => { n = Number(n) || 0; return n >= 1e6 ? (Math.round(n / 1e5) / 10).toLocaleString('id-ID') + 'jt' : n >= 1e3 ? Math.round(n / 1e3).toLocaleString('id-ID') + 'rb' : String(n); };
const lbVal = (t, v) => t === 'deposit' ? rupiah(v) : Number(v).toLocaleString('id-ID') + ' order';
const lbRow = (t, r) => `<div class="v6-lbr${r.me ? ' me' : ''}${r.rank <= 3 ? ' top' + r.rank : ''}"><span class="rk">${lbMedal(r.rank)}</span><span class="nm">${esc(r.name)}</span><b>${lbVal(t, r.value)}</b></div>`;
function openLb(t) { lbType = t; goPage('leaderboard'); }
function setLbType(t) { lbType = t; loadLeaderboard(); }
function setLbPeriod(p) { lbPeriod = p; loadLeaderboard(); }
async function loadLeaderboard() {
  document.querySelectorAll('#lbType button').forEach(b => b.classList.toggle('on', b.dataset.t === lbType));
  document.querySelectorAll('#lbPeriod button').forEach(b => b.classList.toggle('on', b.dataset.p === lbPeriod));
  const list = document.getElementById('lbList'), me = document.getElementById('lbMe'), note = document.getElementById('lbNote');
  if (!list) return;
  const t = lbType, p = lbPeriod;
  list.innerHTML = emptyBox('🏆', 'Memuat…', 'Mengambil peringkat.');
  me.innerHTML = ''; note.textContent = '';
  try {
    const d = await api('/api/leaderboard?type=' + t + '&period=' + p);
    if (t !== lbType || p !== lbPeriod) return; // pindah tab saat memuat
    list.innerHTML = d.top.length ? d.top.map(r => lbRow(t, r)).join('') : emptyBox('🏆', 'Belum ada peringkat', 'Jadilah yang pertama di periode ini.');
    if (d.me && d.me.rank > 10) me.innerHTML = `<div class="v6-lbme"><small>Peringkat kamu</small><div><b>#${d.me.rank}</b><span>${lbVal(t, d.me.value)}</span></div></div>`;
    else if (!d.me) me.innerHTML = `<div class="v6-lbme"><small>Peringkat kamu</small><div><span>Belum masuk peringkat. ${t === 'deposit' ? 'Top up' : 'Beli nomor'} sekarang untuk naik!</span></div><button type="button" onclick="goPage('${t === 'deposit' ? 'deposit' : 'order'}')">${t === 'deposit' ? 'Top Up' : 'Beli Nomor'}</button></div>`;
    note.textContent = 'Diperbarui ' + fmtDate(d.updatedAt) + ' WIB · nama disamarkan · yang dihitung: deposit sukses dan order yang OTP-nya masuk';
  } catch (e) { list.innerHTML = emptyBox('!', 'Gagal memuat', esc(e.message)); }
}
async function loadHomeLb() {
  await Promise.all([['deposit', 'homeLbDep'], ['order', 'homeLbOrd']].map(async ([t, id]) => {
    const box = document.getElementById(id); if (!box) return;
    try {
      const d = await api('/api/leaderboard?type=' + t + '&period=month');
      box.innerHTML = d.top.length ? d.top.slice(0, 3).map(r => `<div class="r"><span>${lbMedal(r.rank)}</span><em>${esc(r.name)}</em><b>${t === 'deposit' ? 'Rp' + lbShort(r.value) : r.value + 'x'}</b></div>`).join('') : '<i>Belum ada data</i>';
    } catch (e) { box.innerHTML = '<i>—</i>'; }
  }));
}

/* ===== landing: logo aplikasi + logo di kartu OTP ===== */
function renderLandingApps() {
  const box = document.getElementById('landApps'); if (!box || box.dataset.ok) return; box.dataset.ok = '1';
  box.innerHTML = ['WhatsApp', 'Telegram', 'Google', 'Instagram', 'TikTok', 'Facebook', 'Shopee', 'Gojek'].map(n => `<div class="tB">${serviceIcon({ name: n })}<span>${n}</span></div>`).join('');
  const hl = document.getElementById('heroLogo'); if (hl && window.APP_ICONS && window.APP_ICONS.whatsapp) hl.src = window.APP_ICONS.whatsapp;
}
renderLandingApps();
/* ===== tema warna (diatur dari owner panel) ===== */
const COLOR_KEY = 'warungotp_colors';
function _lum(hex) { const n = parseInt(String(hex).replace('#', ''), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
const _on = hex => (_lum(hex) > 0.6 ? '#111111' : '#FFFFFF');
function applyColors(t) {
  t = t || {}; const ok = v => /^#[0-9a-fA-F]{6}$/.test(v || '');
  const main = ok(t.themeMain) ? t.themeMain : '#FFD93D', btn = ok(t.themeBtn) ? t.themeBtn : main, nav = ok(t.themeNav) ? t.themeNav : '#FFFFFF';
  const s = document.documentElement.style;
  s.setProperty('--main', main); s.setProperty('--btn', btn); s.setProperty('--nav', nav);
  s.setProperty('--on-main', _on(main)); s.setProperty('--on-btn', _on(btn)); s.setProperty('--on-nav', _on(nav));
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', main);
  try { localStorage.setItem(COLOR_KEY, JSON.stringify({ themeMain: main, themeBtn: btn, themeNav: nav })); } catch (e) { }
}
try { applyColors(JSON.parse(localStorage.getItem(COLOR_KEY) || '{}')); } catch (e) { }

function o_hasOp(r) { return !!(r && (r.hasOperators || forceOps)); }

async function changePassword() {
  const o = document.getElementById('pwOld').value, n = document.getElementById('pwNew').value, n2 = document.getElementById('pwNew2').value;
  if (!o || !n) return toast('Isi password lama dan baru.');
  if (n.length < 8) return toast('Password baru minimal 8 karakter.');
  if (n !== n2) return toast('Ulangi password baru dengan sama persis.');
  try { await api('/api/change-password', { method: 'POST', body: { oldPassword: o, newPassword: n } }); toast('Password berhasil diubah.'); ['pwOld', 'pwNew', 'pwNew2'].forEach(id => document.getElementById(id).value = ''); }
  catch (e) { toast(e.message); }
}

/* ===== SUNTIK SOSMED (bayar langsung QRIS, tanpa deposit) ===== */
const SMM_LIVE = true; // ubah ke true setelah backend /api/smm/* tersambung
const SMM_CATALOG = {
  TikTok: { slug: 'tiktok', hint: 'Link video atau @username TikTok', items: [
    { id: 'tt-fol', name: 'Followers', note: 'Kualitas bagus, garansi 30 hari', per1000: 18000, min: 100, max: 50000, eta: '1-6 jam' },
    { id: 'tt-like', name: 'Likes', note: 'Cepat, tanpa password', per1000: 3500, min: 50, max: 100000, eta: '0-1 jam' },
    { id: 'tt-view', name: 'Views', note: 'Real-time', per1000: 400, min: 1000, max: 1000000, eta: '0-30 menit' }] },
  Instagram: { slug: 'instagram', hint: 'Link postingan atau @username Instagram', items: [
    { id: 'ig-fol', name: 'Followers', note: 'Akun tidak perlu private', per1000: 22000, min: 100, max: 30000, eta: '1-12 jam' },
    { id: 'ig-like', name: 'Likes', note: 'Cepat', per1000: 4000, min: 50, max: 50000, eta: '0-1 jam' },
    { id: 'ig-view', name: 'Views Reels', note: 'Reels & video', per1000: 600, min: 1000, max: 500000, eta: '0-1 jam' }] },
  YouTube: { slug: 'youtube', hint: 'Link video atau channel YouTube', items: [
    { id: 'yt-sub', name: 'Subscribers', note: 'Garansi isi ulang 30 hari', per1000: 85000, min: 50, max: 5000, eta: '1-3 hari' },
    { id: 'yt-view', name: 'Views', note: 'Retensi bagus', per1000: 12000, min: 500, max: 100000, eta: '1-12 jam' },
    { id: 'yt-like', name: 'Likes', note: 'Cepat', per1000: 9000, min: 50, max: 20000, eta: '0-6 jam' }] },
  Facebook: { slug: 'facebook', hint: 'Link halaman atau postingan Facebook', items: [
    { id: 'fb-fol', name: 'Followers Page', note: 'Untuk halaman publik', per1000: 20000, min: 100, max: 20000, eta: '1-12 jam' },
    { id: 'fb-like', name: 'Likes Postingan', note: 'Cepat', per1000: 5000, min: 50, max: 20000, eta: '0-2 jam' }] },
  Telegram: { slug: 'telegram', hint: 'Link channel atau grup Telegram', items: [
    { id: 'tg-mem', name: 'Members', note: 'Channel / grup publik', per1000: 15000, min: 100, max: 30000, eta: '1-6 jam' },
    { id: 'tg-view', name: 'Views Postingan', note: 'Real-time', per1000: 300, min: 500, max: 200000, eta: '0-30 menit' }] },
  X: { slug: 'x', hint: 'Link tweet atau @username', items: [
    { id: 'x-fol', name: 'Followers', note: 'Garansi 30 hari', per1000: 30000, min: 100, max: 10000, eta: '1-12 jam' },
    { id: 'x-like', name: 'Likes', note: 'Cepat', per1000: 8000, min: 50, max: 10000, eta: '0-2 jam' }] }
};
let smm = { plat: 'TikTok', svc: 0, tmr: null };
const smmSvc = () => SMM_CATALOG[smm.plat].items[smm.svc];
const smmQty = () => parseInt(String(document.getElementById('smmQty').value || '').replace(/\D/g, ''), 10) || 0;
const smmTotal = () => Math.ceil(smmSvc().per1000 * smmQty() / 1000);
let smmRemoteLoaded = false;
async function smmInit() {
  const f = document.getElementById('smmForm'); if (!f) return;
  if (!smmRemoteLoaded) {
    try {
      const d = await api('/api/smm/services'); const rows = d.services || []; const grouped = {};
      rows.forEach(x => { const cat = x.category || 'Lainnya'; if (!grouped[cat]) grouped[cat] = { slug: cat.toLowerCase(), hint: 'Masukkan link atau username target', items: [] }; grouped[cat].items.push({ id: x.id, name: x.name, note: x.note || 'Layanan Fayupedia', per1000: Math.ceil(Number(x.rate) * (1 + (Number(window.SMM_MARKUP_PERCENT) || 0) / 100)), min: x.min, max: x.max, eta: 'Sesuai provider' }); });
      if (!Object.keys(grouped).length) throw new Error('Daftar layanan Fayupedia kosong.');
      Object.keys(SMM_CATALOG).forEach(k => delete SMM_CATALOG[k]); Object.assign(SMM_CATALOG, grouped); smm.plat = Object.keys(SMM_CATALOG)[0]; smm.svc = 0; smmRemoteLoaded = true;
    } catch (e) { toast('Gagal memuat layanan Fayupedia: ' + e.message); }
  }
  document.getElementById('smmPaying').classList.add('hidden'); document.getElementById('smmDone').classList.add('hidden'); f.classList.remove('hidden');
  document.getElementById('smmPlat').innerHTML = Object.keys(SMM_CATALOG).map(n => `<div class="tB ${n === smm.plat ? 'sel' : ''}" onclick="smmPickPlat('${n}')">${serviceIcon({ name: n })}<span>${n}</span></div>`).join('');
  smmRenderSvc(); smmCalc();
}
function smmPickPlat(n) { smm.plat = n; smm.svc = 0; document.getElementById('smmQty').value = ''; smmInit(); }
function smmPickSvc(i) { smm.svc = i; smmRenderSvc(); smmCalc(); }
function smmRenderSvc() {
  const c = SMM_CATALOG[smm.plat];
  document.getElementById('smmSvc').innerHTML = c.items.map((s, i) => `<div class="cB ${i === smm.svc ? 'sel' : ''}" onclick="smmPickSvc(${i})"><div class="cBr"><span class="ct"><b>${s.name}</b><small>${s.note} · ${s.eta}</small></span><span class="pz">${rupiah(s.per1000)}<i>/1000</i></span></div></div>`).join('');
  document.getElementById('smmTarget').placeholder = c.hint; document.getElementById('smmHint').textContent = 'Min ' + c.items[smm.svc].min.toLocaleString('id-ID') + ' · Maks ' + c.items[smm.svc].max.toLocaleString('id-ID');
  document.getElementById('smmChips').innerHTML = [100, 500, 1000, 5000, 10000].filter(n => n >= c.items[smm.svc].min && n <= c.items[smm.svc].max).map(n => `<button type="button" onclick="smmSetQty(${n})">${n.toLocaleString('id-ID')}</button>`).join('');
}
function smmSetQty(n) { document.getElementById('smmQty').value = n.toLocaleString('id-ID'); smmCalc(); }
function smmCalc() {
  const el = document.getElementById('smmQty'), n = smmQty(); el.value = n ? n.toLocaleString('id-ID') : '';
  const s = smmSvc(), t = document.getElementById('smmTarget').value.trim();
  document.querySelectorAll('#smmChips button').forEach(b => b.classList.toggle('on', parseInt(b.textContent.replace(/\D/g, ''), 10) === n));
  document.getElementById('smmSumSvc').textContent = smm.plat + ' ' + s.name;
  document.getElementById('smmSumTgt').textContent = t || '-';
  document.getElementById('smmSumQty').textContent = n ? n.toLocaleString('id-ID') : '-';
  document.getElementById('smmSumTot').textContent = n ? rupiah(smmTotal()) : 'Rp0';
}
function smmValidate() {
  const s = smmSvc(), n = smmQty(), t = document.getElementById('smmTarget').value.trim();
  if (!t) return 'Isi target (username atau link) dulu.';
  if (!n) return 'Isi jumlahnya dulu.';
  if (n < s.min) return 'Jumlah minimal ' + s.min.toLocaleString('id-ID') + '.';
  if (n > s.max) return 'Jumlah maksimal ' + s.max.toLocaleString('id-ID') + '.';
  return '';
}
function smmQrSvg(seed) {
  let x = seed || 7; const r = () => (x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, N = 29, c = 8; let d = '';
  const fin = (ox, oy) => `<rect x="${ox * c}" y="${oy * c}" width="${7 * c}" height="${7 * c}" fill="#111"/><rect x="${(ox + 1) * c}" y="${(oy + 1) * c}" width="${5 * c}" height="${5 * c}" fill="#fff"/><rect x="${(ox + 2) * c}" y="${(oy + 2) * c}" width="${3 * c}" height="${3 * c}" fill="#111"/>`;
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) { const inF = (i < 8 && k < 8) || (i > N - 9 && k < 8) || (i < 8 && k > N - 9); if (!inF && r() > 0.52) d += `<rect x="${i * c}" y="${k * c}" width="${c}" height="${c}" fill="#111"/>`; }
  return `<svg viewBox="0 0 ${N * c} ${N * c}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fff"/>${d}${fin(0, 0)}${fin(N - 7, 0)}${fin(0, N - 7)}</svg>`;
}
async function smmPay() {
  const err = smmValidate(); if (err) return toast(err);
  const s = smmSvc(), n = smmQty(), t = document.getElementById('smmTarget').value.trim(), total = smmTotal();
  let order = { id: 'SMM' + Date.now().toString().slice(-6), expiresAt: Date.now() + 15 * 60 * 1000, demo: true };
  if (SMM_LIVE) { try { const d = await api('/api/smm/order', { method: 'POST', body: { serviceId: s.id, target: t, quantity: n } }); order = { ...order, ...d.order, demo: false }; } catch (e) { return toast(e.message); } }
  smm.order = { ...order, plat: smm.plat, svc: s.name, target: t, qty: n, total };
  document.getElementById('smmForm').classList.add('hidden'); document.getElementById('smmPaying').classList.remove('hidden');
  document.getElementById('smmQr').innerHTML = smmQrSvg(parseInt(order.id.replace(/\D/g, ''), 10));
  document.getElementById('smmPayInfo').innerHTML = `<div><span>LAYANAN</span><b>${smm.plat} ${s.name}</b></div><div><span>TARGET</span><b>${esc(t)}</b></div><div><span>JUMLAH</span><b>${n.toLocaleString('id-ID')}</b></div><div class="t"><span>TOTAL BAYAR</span><b>${rupiah(total)}</b></div>`;
  document.getElementById('smmDemoTag').classList.toggle('hidden', !order.demo);
  clearInterval(smm.tmr); const tick = () => { const ms = Math.max(0, order.expiresAt - Date.now()); document.getElementById('smmCount').textContent = String(Math.floor(ms / 60000)).padStart(2, '0') + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0'); if (ms <= 0) clearInterval(smm.tmr); }; tick(); smm.tmr = setInterval(tick, 1000);
}
function smmCancel() { clearInterval(smm.tmr); smmInit(); toast('Pembayaran dibatalkan.'); }
function smmCheck() {
  if (smm.order && smm.order.demo) { clearInterval(smm.tmr); document.getElementById('smmPaying').classList.add('hidden'); document.getElementById('smmDone').classList.remove('hidden'); document.getElementById('smmDoneId').textContent = smm.order.id; return; }
  toast('Belum ada pembayaran masuk. Coba lagi sebentar.');
}

/* ===== SUNTIK SOSMED: saldo bersama + Fayupedia ===== */
async function smmPay() {
  const err = smmValidate(); if (err) return toast(err);
  { const m = maintOf('smm'); if (m) return showMaint(m); }
  const s = smmSvc(), n = smmQty(), t = document.getElementById('smmTarget').value.trim();
  const btn = document.getElementById('smmPay'); btn.disabled = true; btn.textContent = 'MEMPROSES ORDER…';
  try {
    const d = await api('/api/smm/order', { method: 'POST', body: { itemId: s.id, target: t, quantity: n } });
    smm.order = d.order; if (d.balance != null) setBalance(d.balance);
    document.getElementById('smmForm').classList.add('hidden'); document.getElementById('smmPaying').classList.add('hidden'); document.getElementById('smmDone').classList.remove('hidden');
    document.getElementById('smmDoneId').textContent = d.order.id;
    const title = document.querySelector('#smmDone h2'); if (title) title.textContent = d.order.status === 'provider_unknown' ? 'ORDER PERLU PENGECEKAN' : 'ORDER BERHASIL DIBUAT!';
    const desc = document.querySelector('#smmDone p'); if (desc) desc.textContent = d.order.status === 'provider_unknown' ? 'Status provider belum terkonfirmasi. Saldo ditahan sementara untuk pengecekan.' : 'Pesanan sudah diteruskan ke Fayupedia.';
    toast('Order dibuat. Saldo terpotong ' + rupiah(d.order.price) + '.');
  } catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = 'PESAN DENGAN SALDO →'; }
}
async function smmCheck(silent) {
  if (!smm.order) return;
  try {
    const d = await api('/api/smm/check?id=' + encodeURIComponent(smm.order.id)); smm.order = d.order;
    if (d.balance != null) setBalance(d.balance);
    const desc = document.querySelector('#smmDone p');
    if (desc) desc.textContent = 'Status pesanan: ' + String(d.order.status || 'pending').toUpperCase();
    if (!silent) toast('Status: ' + String(d.order.status || 'pending'));
  } catch (e) { if (!silent) toast(e.message); }
}
function smmCancel() { smmInit(); toast('Kembali ke daftar layanan.'); }

