const ALLOWED_ORIGINS = ['https://warungotp.biz.id', 'https://www.warungotp.biz.id', 'https://market-otp.my.id', 'https://market-otp.anakjbstore54.worker.dev', 'http://localhost:3071'];

function getCorsHeaders(origin) {
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Max-Age': '86400'
  };
}

function jsonResponse(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status: status,
    headers: { 'Content-Type': 'application/json', ...getCorsHeaders(origin) }
  });
}

function base64UrlEncode(obj) {
  const str = JSON.stringify(obj);
  const b64 = btoa(unescape(encodeURIComponent(str)));
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeToJson(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) { s += '='; }
  const decoded = atob(s);
  return JSON.parse(decodeURIComponent(escape(decoded)));
}

async function hashPassword(password) {
  const data = new TextEncoder().encode(password + 'market-otp-salt-rahasia-2026');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function makeToken(user, jwtSecret) {
  const header = base64UrlEncode({ alg: 'HS256', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode({ sub: user.id, username: user.username, name: user.name, iat: now, exp: now + 7 * 86400 });
  const input = header + '.' + payload;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(jwtSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input));
  const signatureArray = Array.from(new Uint8Array(signatureBuffer));
  let binary = '';
  for (let i = 0; i < signatureArray.length; i++) { binary += String.fromCharCode(signatureArray[i]); }
  const signature = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return input + '.' + signature;
}

async function verifyToken(token, jwtSecret) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const input = parts[0] + '.' + parts[1];
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(jwtSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    let sigString = parts[2].replace(/-/g, '+').replace(/_/g, '/');
    while (sigString.length % 4) { sigString += '='; }
    const sigBinary = atob(sigString);
    const sigBytes = new Uint8Array(sigBinary.length);
    for (let i = 0; i < sigBinary.length; i++) { sigBytes[i] = sigBinary.charCodeAt(i); }
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(input));
    if (!valid) return null;
    const payload = base64UrlDecodeToJson(parts[1]);
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) return null;
    return payload;
  } catch (e) { return null; }
}



// ============ Notifikasi Telegram (channel + owner) ============
const tgEsc = v => String(v == null ? '-' : v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const tgTime = () => new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB';
const maskPhone = p => { const t = String(p || ''); return t.length > 6 ? t.slice(0, 4) + '****' + t.slice(-2) : 'disamarkan'; };
const maskUser = u => { const t = String(u == null ? '' : u); if (!t) return '-'; const at = t.indexOf('@'); const name = at > 0 ? t.slice(0, at) : t; const dom = at > 0 ? t.slice(at) : ''; return name.slice(0, 3) + '***' + dom; };
const tgTag = v => String(v == null ? '' : v).replace(/[^A-Za-z0-9]/g, '');
const tgOn = (env, name) => { const v = String(env[name] == null ? '' : env[name]).trim().toLowerCase(); return !['false', '0', 'no', 'off'].includes(v); };

async function tgSend(env, chatId, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !chatId) { console.error('[telegram] dilewati: ' + (!env.TELEGRAM_BOT_TOKEN ? 'TELEGRAM_BOT_TOKEN' : 'chat id (TELEGRAM_CHANNEL_ID / OWNER_TELEGRAM_ID)') + ' belum diisi di Variables Worker.'); return; }
  const body = { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true };
  const siteUrl = String(env.WEBSITE_URL || 'https://warungotp.biz.id').trim();
  body.reply_markup = { inline_keyboard: [[{ text: '🌐 BUKA WEBSITE WARUNG OTP', url: siteUrl }]] };
  try {
    const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const result = await r.json().catch(() => ({}));
    if (!r.ok || !result.ok) {
      console.error('[telegram] gagal kirim ke ' + chatId + ' (HTTP ' + r.status + '): ' + String(result.description || 'Telegram API menolak pesan').slice(0, 300));
    }
  } catch (e) { console.error('[telegram] error: ' + (e && e.message)); }
}

function notify(ctx, env, kind, d) {
  let p = null;
  if (kind === 'order' && tgOn(env, 'ENABLE_ORDER_SUCCESS_NOTIFY')) {
    p = tgSend(env, env.TELEGRAM_CHANNEL_ID, `✅ <b>ORDER COMPLETED</b>\n\n👤 User: ${tgEsc(maskUser(d.username))}\n📱 Layanan: ${tgEsc(d.service)}\n🌍 Negara: ${tgEsc(d.country)}\n💰 Total Harga: Rp${Number(d.price).toLocaleString('id-ID')}\n\n#${tgTag(d.service)} #${tgTag(d.country)} #WarungOTP`);
  } else if (kind === 'deposit_pending' && tgOn(env, 'ENABLE_DEPOSIT_PENDING_NOTIFY')) {
    p = tgSend(env, env.TELEGRAM_CHANNEL_ID, `🟡 <b>DEPOSIT PENDING</b>\n\n👤 User: ${tgEsc(maskUser(d.username))}\n💵 Jumlah: Rp${Number(d.amount).toLocaleString('id-ID')}\n💳 Metode: qris\n⏳ Status: PENDING\n\n#Deposit #WarungOTP`);
  } else if (kind === 'deposit' && tgOn(env, 'ENABLE_DEPOSIT_SUCCESS_NOTIFY')) {
    p = tgSend(env, env.TELEGRAM_CHANNEL_ID, `🟢 <b>DEPOSIT SUKSES</b>\n\n👤 User: ${tgEsc(maskUser(d.username))}\n💵 Jumlah: Rp${Number(d.amount).toLocaleString('id-ID')}\n💳 Metode: qris\n✅ Status: SUCCESS\n\n#Deposit #WarungOTP`);
  } else if (kind === 'member' && tgOn(env, 'ENABLE_NEW_MEMBER_NOTIFY')) {
    p = tgSend(env, env.OWNER_TELEGRAM_ID, `<b>𝗪𝗔𝗥𝗨𝗡𝗚 𝗢𝗧𝗣 · 𝗠𝗘𝗠𝗕𝗘𝗥 𝗕𝗔𝗥𝗨</b>\n━━━━━━━━━━━━━━\n🎉 <b>MEMBER BARU TERDAFTAR</b>\n👤 Nama: ${tgEsc(d.name)}\n🔑 Username: <code>${tgEsc(d.username)}</code>\n📧 Email: <code>${tgEsc(d.email || '-')}</code>\n🕒 ${tgTime()}\n━━━━━━━━━━━━━━`);
  }
  if (p && ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
}

// ============ AscnOTP: order & deposit ============
const PROVIDER = 'https://ascnotp.com';
const FINAL_ORDER = ['received', 'cancelled', 'expired'];

async function callProvider(env, path, opts = {}) {
  if (opts.auth && !env.ASCNOTP_API_KEY) {
    return { status: 500, data: { success: false, message: 'ASCNOTP_API_KEY belum diisi di Variables Worker.' } };
  }
  const headers = { Accept: 'application/json' };
  if (opts.body) headers['Content-Type'] = 'application/json';
  if (opts.auth) headers['Authorization'] = 'Bearer ' + env.ASCNOTP_API_KEY;
  try {
    const r = await fetch(PROVIDER + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { success: false, message: 'Respons provider tidak valid.' }; }
    return { status: r.status, data };
  } catch (e) {
    return { status: 502, data: { success: false, message: 'Provider tidak dapat dihubungi.' } };
  }
}


// Cache data publik provider biar order & daftar negara tidak nunggu provider terus
async function cachedProvider(env, ctx, path, ttl) {
  const key = new Request('https://cache.warungotp.internal' + path);
  try {
    const hit = await caches.default.match(key);
    if (hit) return { status: 200, data: await hit.json() };
  } catch (e) {}
  const r = await callProvider(env, path);
  if (r.status === 200 && r.data && r.data.success) {
    const put = caches.default.put(key, new Response(JSON.stringify(r.data), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=' + ttl } }));
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(put);
  }
  return r;
}

function sellPrice(env, base) {
  const flat = Number(env.MARKUP_FLAT || 0) || 0;
  const pct = Number(env.MARKUP_PERCENT || 0) || 0;
  return Math.ceil(Number(base) + flat + (Number(base) * pct) / 100);
}

// ============ Penyimpanan D1 (pengganti KV, antarmuka sama) ============
// Data tersimpan permanen di D1 (tabel kv). Kalau key belum ada di D1, dibaca dari KV lama
// lalu disalin otomatis, jadi user & saldo lama tidak hilang. Tanpa binding DB, tetap pakai KV.
function makeStore(env) {
  const db = env.DB, old = env.USERS;
  if (!db) return old;
  const now = () => Math.floor(Date.now() / 1000);
  return {
    old, db,
    async get(key) {
      const r = await db.prepare('SELECT value, exp FROM kv WHERE key = ?1').bind(key).first();
      if (r) return (r.value !== null && (!r.exp || r.exp > now())) ? r.value : null;
      if (!old) return null;
      const v = await old.get(key);
      if (v === null || v === undefined) return null;
      await db.prepare('INSERT OR IGNORE INTO kv (key, value, exp) VALUES (?1, ?2, NULL)').bind(key, v).run();
      return v;
    },
    async put(key, value, opts) {
      const exp = opts && opts.expirationTtl ? now() + Number(opts.expirationTtl) : null;
      await db.prepare('INSERT INTO kv (key, value, exp) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = ?2, exp = ?3').bind(key, String(value), exp).run();
    },
    async delete(key) { // value NULL = tanda terhapus, supaya tidak "hidup lagi" dari KV lama
      await db.prepare('INSERT INTO kv (key, value, exp) VALUES (?1, NULL, NULL) ON CONFLICT(key) DO UPDATE SET value = NULL, exp = NULL').bind(key).run();
    },
    async list(opts) {
      const o = opts || {};
      const prefix = o.prefix || '', limit = Math.min(Number(o.limit) || 1000, 1000);
      const off = o.cursor ? (parseInt(o.cursor, 10) || 0) : 0;
      const rs = await db.prepare('SELECT key FROM kv WHERE key >= ?1 AND key < ?2 AND value IS NOT NULL AND (exp IS NULL OR exp > ?3) ORDER BY key LIMIT ?4 OFFSET ?5').bind(prefix, prefix + '\uffff', now(), limit + 1, off).all();
      const rows = rs.results || [];
      const complete = rows.length <= limit;
      return { keys: rows.slice(0, limit).map(r => ({ name: r.key })), list_complete: complete, cursor: complete ? undefined : String(off + limit) };
    }
  };
}

async function kvGetJson(env, key) { const s = await env.USERS.get(key); return s ? JSON.parse(s) : null; }
async function kvPutJson(env, key, val) { await env.USERS.put(key, JSON.stringify(val)); }
async function getBalance(env, uid) { return parseInt((await env.USERS.get('balance:' + uid)) || '0', 10) || 0; }
async function addBalance(env, uid, delta) {
  if (!env.DB) { // tanpa D1: cara lama (KV)
    const b = (await getBalance(env, uid)) + delta;
    await env.USERS.put('balance:' + uid, String(b));
    return b;
  }
  const key = 'balance:' + uid;
  await env.USERS.get(key); // pindahkan saldo lama dari KV ke D1 bila belum ada
  const r = await env.DB.prepare("INSERT INTO kv (key, value, exp) VALUES (?1, CAST(?2 AS TEXT), NULL) ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(COALESCE(value,'0') AS INTEGER) + ?2 AS TEXT), exp = NULL RETURNING value").bind(key, delta).first();
  return parseInt(r && r.value, 10) || 0;
}
// Potong saldo secara atomik. Mengembalikan saldo baru, atau null kalau saldo tidak cukup.
async function spendBalance(env, uid, amount) {
  if (!env.DB) {
    const b = await getBalance(env, uid);
    if (b < amount) return null;
    return addBalance(env, uid, -amount);
  }
  const key = 'balance:' + uid;
  await env.USERS.get(key);
  const r = await env.DB.prepare("UPDATE kv SET value = CAST(CAST(value AS INTEGER) - ?2 AS TEXT) WHERE key = ?1 AND value IS NOT NULL AND CAST(value AS INTEGER) >= ?2 RETURNING value").bind(key, amount).first();
  return r ? (parseInt(r.value, 10) || 0) : null;
}
async function pushIndex(env, key, id, cap) {
  const arr = (await kvGetJson(env, key)) || [];
  arr.unshift(id);
  await kvPutJson(env, key, arr.slice(0, cap || 100));
}

// ============ Owner panel: helpers ============
const DEFAULT_SETTINGS = {
  marquee: '🚀 Welcome to Warung OTP — Your Digital Number Store. Praktis, mudah, dan transparan. Terima kasih telah menjadi bagian dari kami!',
  maintenance: false,
  maintenanceMsg: 'Sistem sedang maintenance. Order dan deposit dijeda sementara.',
  maintenanceOrder: false,
  maintenanceOrderMsg: 'Order nomor sedang maintenance. Coba lagi nanti.',
  maintenanceDeposit: false,
  maintenanceDepositMsg: 'Deposit sedang maintenance. Coba lagi nanti.',
  markupFlat: null,
  markupPercent: null
};
let PUB_CACHE = { t: 0, v: null };
let SETTINGS_CACHE = { t: 0, v: null };
async function getSettings(env) {
  if (SETTINGS_CACHE.v && Date.now() - SETTINGS_CACHE.t < 15000) return SETTINGS_CACHE.v;
  let saved = null;
  try { saved = await kvGetJson(env, 'settings:site'); } catch (e) { }
  const v = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  SETTINGS_CACHE = { t: Date.now(), v };
  return v;
}
function withSettings(env, S) {
  const e = Object.create(env);
  if (S.markupFlat != null) e.MARKUP_FLAT = S.markupFlat;
  if (S.markupPercent != null) e.MARKUP_PERCENT = S.markupPercent;
  return e;
}
async function bumpStat(env, d) {
  try {
    const s = (await kvGetJson(env, 'stat:total')) || {};
    for (const k in d) s[k] = (Number(s[k]) || 0) + d[k];
    if (!s.since) s.since = new Date().toISOString();
    await kvPutJson(env, 'stat:total', s);
  } catch (e) { /* statistik tidak boleh mengganggu transaksi */ }
}
async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(String(a))), crypto.subtle.digest('SHA-256', enc.encode(String(b)))]);
  const A = new Uint8Array(x), B = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < A.length; i++) d |= A[i] ^ B[i];
  return d === 0;
}
async function signPayload(payload, jwtSecret) {
  const header = base64UrlEncode({ alg: 'HS256', typ: 'JWT' });
  const input = header + '.' + base64UrlEncode(payload);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(jwtSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input)));
  let bin = '';
  for (let i = 0; i < sig.length; i++) bin += String.fromCharCode(sig[i]);
  return input + '.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function authOwner(request, env) {
  const t = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const p = await verifyToken(t, env.JWT_SECRET);
  return p && p.role === 'owner' ? p : null;
}

async function authUser(request, env) {
  const h = request.headers.get('Authorization') || '';
  const t = h.replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const p = await verifyToken(t, env.JWT_SECRET);
  if (!p || p.role) return null; // token owner tidak boleh dipakai sebagai member
  if (p.username && await env.USERS.get('ban:' + String(p.username).toLowerCase())) return { banned: true };
  return { id: p.sub, username: p.username };
}

const LOGO_SLUGS = { whatsapp: 'whatsapp', telegram: 'telegram', instagram: 'instagram', facebook: 'facebook', tiktok: 'tiktok', google: 'google', gmail: 'gmail', shopee: 'shopee', tokopedia: 'tokopedia', gojek: 'gojek', grab: 'grab', line: 'line', discord: 'discord', twitter: 'x', x: 'x', netflix: 'netflix', spotify: 'spotify', openai: 'openai', chatgpt: 'openai', apple: 'apple', paypal: 'paypal', steam: 'steam', snapchat: 'snapchat', viber: 'viber', signal: 'signal', wechat: 'wechat', yahoo: 'yahoo', amazon: 'amazon', uber: 'uber', bukalapak: 'bukalapak', lazada: 'lazada', youtube: 'youtube', linkedin: 'linkedin', reddit: 'reddit', pinterest: 'pinterest', twitch: 'twitch', github: 'github', binance: 'binance', tinder: 'tinder', badoo: 'badoo', olx: 'olx' };
function serviceLogo(name) {
  const k = String(name == null ? '' : name).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim();
  if (!k) return null;
  const parts = k.split(/\s+/);
  let slug = LOGO_SLUGS[k.replace(/\s+/g, '')] || LOGO_SLUGS[parts[0]];
  if (!slug) { for (const p of parts) { if (LOGO_SLUGS[p]) { slug = LOGO_SLUGS[p]; break; } } }
  return slug ? 'https://cdn.simpleicons.org/' + slug : null;
}
function publicOrder(o) {
  return { logo: serviceLogo(o.service || o.serviceId), id: o.id, phone: o.phone, service: o.service, country: o.country, price: o.price, status: o.status, otpCode: o.otpCode || null, otpMsg: o.otpMsg || null, refunded: !!o.refunded, createdAt: o.createdAt, expiredAt: o.expiredAt || null, cancelAvailableAt: o.cancelAvailableAt || null };
}
function publicDeposit(d) {
  return { id: d.id, amount: d.amount, total: d.total, fee: d.fee, status: d.status, credited: !!d.credited, qrString: d.qrString || null, createdAt: d.createdAt, expiredAt: d.expiredAt || null };
}

async function refundOrder(env, rec) {
  if (rec.refunded) return;
  // Klaim atomik: dua proses sekaligus (tombol batal + polling 5 detik) tidak boleh sama-sama mengembalikan saldo.
  if (!(await claimOnce(env, 'claim:refund:' + rec.id))) { rec.refunded = true; return; }
  rec.refunded = true;
  await kvPutJson(env, 'order:' + rec.id, rec);
  await addBalance(env, rec.userId, rec.price);
  await bumpStat(env, { refunds: 1, revenue: -rec.price, profit: -(rec.price - (Number(rec.basePrice) || rec.price)) });
}

async function refreshOrder(env, rec, ctx) {
  if (FINAL_ORDER.includes(rec.status)) return rec;
  const now = Date.now();
  const createdAt = new Date(rec.createdAt).getTime();
  if (!rec.expiredAt) rec.expiredAt = new Date(createdAt + 15 * 60 * 1000).toISOString();
  if (now >= new Date(rec.expiredAt).getTime()) {
    const cancel = await callProvider(env, '/api/otp/cancel/' + encodeURIComponent(rec.providerId || rec.id), { method: 'POST', auth: true });
    if (cancel.data && cancel.data.success) {
      rec.status = 'expired';
      if (cancel.data.data && cancel.data.data.refunded) await refundOrder(env, rec);
      await kvPutJson(env, 'order:' + rec.id, rec);
      return rec;
    }
  }
  const providerId = rec.providerId || rec.id;
  const r = await callProvider(env, '/api/otp/status/' + encodeURIComponent(providerId), { auth: true });
  if (!r.data || !r.data.success) { await kvPutJson(env, 'order:' + rec.id, rec); return rec; }
  const d = r.data.data || {};
  const st = String(d.status || '').toLowerCase();
  if (d.otpCode || d.otpMsg || st === 'received') {
    rec.otpCode = d.otpCode || null;
    rec.otpMsg = d.otpMsg || null;
    rec.status = 'received';
    if (!rec.notified && await claimOnce(env, 'claim:ord:' + rec.id)) {
      rec.notified = true;
      await bumpStat(env, { orders: 1 }); // total order hanya dihitung jika OTP masuk
      notify(ctx, env, 'order', { username: rec.username, country: rec.country, service: rec.service, price: rec.price, phone: rec.phone, orderId: rec.id });
    }
  } else if (['cancelled', 'canceled', 'expired', 'refunded', 'failed'].includes(st)) {
    rec.status = st === 'expired' ? 'expired' : 'cancelled';
    await refundOrder(env, rec);
  } else if (st) rec.status = st;
  await kvPutJson(env, 'order:' + rec.id, rec);
  return rec;
}
// Klaim atomik: hanya SATU request yang boleh lanjut (mencegah saldo/notif ganda saat polling bersamaan).
async function claimOnce(env, key) {
  if (env.DB) {
    const r = await env.DB.prepare("INSERT OR IGNORE INTO kv (key, value, exp) VALUES (?1, '1', NULL)").bind(key).run();
    return !!(r && r.meta && r.meta.changes > 0);
  }
  if (await env.USERS.get(key)) return false;
  await env.USERS.put(key, '1', { expirationTtl: 60 * 60 * 24 * 7 });
  return true;
}
async function refreshDeposit(env, rec, ctx) {
  if (rec.status !== 'pending') return rec;
  // Payment window is fixed at 18 minutes from creation.
  if (rec.expiredAt && Date.now() >= new Date(rec.expiredAt).getTime()) {
    rec.status = 'expired';
    await kvPutJson(env, 'deposit:' + rec.id, rec);
    return rec;
  }
  const r = await callProvider(env, '/api/deposit/status/' + encodeURIComponent(rec.id), { auth: true });
  if (!r.data || !r.data.success) return rec;
  const st = String((r.data.data || {}).status || '').toLowerCase();
  if (st === 'success') {
    if (!rec.credited && await claimOnce(env, 'claim:dep:' + rec.id)) {
      rec.credited = true;
      rec.status = 'success';
      await kvPutJson(env, 'deposit:' + rec.id, rec);
      await addBalance(env, rec.userId, rec.amount);
      await bumpStat(env, { deposits: 1, depositAmount: rec.amount });
      notify(ctx, env, 'deposit', { username: rec.username || rec.userId, amount: rec.amount, depositId: rec.id });
    }
  } else if (['expired', 'cancelled', 'canceled', 'failed'].includes(st)) {
    rec.status = st === 'canceled' ? 'cancelled' : st;
    await kvPutJson(env, 'deposit:' + rec.id, rec);
  }
  return rec;
}

async function handleApp(request, env, ctx, path, method, origin, forcedUser) {
  const isApp = path.startsWith('/api/otp/') || path === '/api/balance' || path === '/api/orders' || path === '/api/deposits' || path === '/api/leaderboard' || /^\/api\/(order|deposit)(\/|$)/.test(path);
  if (!isApp) return null;
  const user = forcedUser || await authUser(request, env);
  if (!user) return jsonResponse({ message: 'Sesi tidak valid. Silakan login ulang.' }, 401, origin);
  if (user.banned) return jsonResponse({ message: 'Akun kamu diblokir. Hubungi admin.' }, 403, origin);
  const J = (data, status) => jsonResponse(data, status || 200, origin);
  const SET = await getSettings(env);
  if (method === 'POST' && path === '/api/order' && (SET.maintenance || SET.maintenanceOrder)) return J({ message: (SET.maintenance ? SET.maintenanceMsg : SET.maintenanceOrderMsg) || 'Order sedang maintenance.' }, 503);
  if (method === 'POST' && path === '/api/deposit' && (SET.maintenance || SET.maintenanceDeposit)) return J({ message: (SET.maintenance ? SET.maintenanceMsg : SET.maintenanceDepositMsg) || 'Deposit sedang maintenance.' }, 503);
  const url = new URL(request.url);
  let m;

  if (path === '/api/leaderboard' && method === 'GET') {
    const type = url.searchParams.get('type') === 'order' ? 'order' : 'deposit';
    const pr = url.searchParams.get('period');
    const period = pr === 'week' || pr === 'month' ? pr : 'all';
    const lb = await lbRows(env, type, period);
    const top = lb.rows.slice(0, 10).map((r, i) => ({ rank: i + 1, name: r.uid === user.id ? 'Kamu' : r.name, value: r.v, extra: r.n, me: r.uid === user.id }));
    const idx = lb.rows.findIndex((r) => r.uid === user.id);
    return J({ type, period, updatedAt: new Date(lb.t).toISOString(), total: lb.rows.length, top, me: idx >= 0 ? { rank: idx + 1, value: lb.rows[idx].v, extra: lb.rows[idx].n } : null });
  }

  if (path === '/api/balance' && method === 'GET') return J({ balance: await getBalance(env, user.id) });

  if (path === '/api/otp/services' && method === 'GET') {
    const r = await cachedProvider(env, ctx, '/api/otp/services', 300);
    if (r.data && r.data.success && Array.isArray(r.data.data)) {
      r.data = Object.assign({}, r.data, { data: r.data.data.map(sv => Object.assign({}, sv, { logo: sv.logo || sv.icon || sv.image || serviceLogo(sv.name || sv.serviceName || sv.serviceId || sv.id) })) });
    }
    return J(r.data, r.status);
  }
  if (path === '/api/otp/countries' && method === 'GET') {
    const sid = url.searchParams.get('serviceId') || '';
    if (!sid) return J({ message: 'serviceId wajib.' }, 400);
    const r = await cachedProvider(env, ctx, '/api/otp/countries?serviceId=' + encodeURIComponent(sid), 30);
    if (r.data && r.data.success && Array.isArray(r.data.data)) {
      r.data.data = r.data.data.map(c => ({ countryId: c.countryId, name: c.name, isoCode: c.isoCode, stockTotal: c.stockTotal, pricelist: (c.pricelist || []).map(o => ({ offerId: o.offerId, price: sellPrice(env, o.price), stock: o.stock, available: o.available, label: o.label, hasOperators: o.hasOperators })) }));
    }
    return J(r.data, r.status);
  }
  if (path === '/api/otp/operators' && method === 'GET') {
    const oid = url.searchParams.get('offerId') || '';
    if (!oid) return J({ message: 'offerId wajib.' }, 400);
    const r = await callProvider(env, '/api/otp/operators?offerId=' + encodeURIComponent(oid));
    return J(r.data, r.status);
  }

  if (path === '/api/order' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const serviceId = String(body.serviceId || '');
    const offerId = String(body.offerId || '');
    if (!serviceId || !offerId) return J({ message: 'Layanan dan negara wajib dipilih.' }, 400);
    const c = await cachedProvider(env, ctx, '/api/otp/countries?serviceId=' + encodeURIComponent(serviceId), 30);
    if (!c.data || !c.data.success) return J({ message: (c.data && c.data.message) || 'Gagal mengambil harga.' }, 502);
    let offer = null, countryName = '';
    for (const country of c.data.data || []) {
      for (const o of country.pricelist || []) { if (o.offerId === offerId) { offer = o; countryName = country.name; } }
    }
    if (!offer || !offer.available || !(offer.stock > 0)) return J({ message: 'Stok nomor sedang kosong.' }, 400);
    const price = sellPrice(env, offer.price);
    const bal = await getBalance(env, user.id);
    if (bal < price) return J({ message: 'Saldo tidak cukup. Harga Rp' + price.toLocaleString('id-ID') + ', saldo kamu Rp' + bal.toLocaleString('id-ID') + '.' }, 402);
    const spent = await spendBalance(env, user.id, price);
    if (spent === null) return J({ message: 'Saldo tidak cukup. Harga Rp' + price.toLocaleString('id-ID') + '.' }, 402);
    const reqBody = { serviceId, serviceName: String(body.serviceName || '').slice(0, 60), countryId: offerId, countryName };
    if (offer.hasOperators) reqBody.operator = String(body.operator || 'any');
    const pr = await callProvider(env, '/api/otp/order', { method: 'POST', auth: true, body: reqBody });
    const od = pr.data && pr.data.data;
    if (!pr.data || !pr.data.success || !od || !od.orderId) {
      const refundedBalance = await addBalance(env, user.id, price);
      return J({ message: (pr.data && pr.data.message) || 'Order gagal. Saldo dikembalikan.', balance: refundedBalance, refunded: true }, pr.status >= 400 ? pr.status : 400);
    }
    const created = new Date();
    // Local ID must be unique even if the provider reuses an orderId.
    // providerId is only used when checking/cancelling the provider order.
    const rec = { id: crypto.randomUUID(), providerId: String(od.orderId), userId: user.id, username: user.username, phone: od.phone, service: od.service || serviceId, serviceId, country: od.country || countryName, price, basePrice: offer.price, status: od.status || 'waiting', otpCode: null, otpMsg: null, refunded: false, createdAt: created.toISOString(), cancelAvailableAt: new Date(created.getTime() + 5 * 60 * 1000).toISOString(), expiredAt: new Date(created.getTime() + 15 * 60 * 1000).toISOString() };
    await kvPutJson(env, 'order:' + rec.id, rec);
    await pushIndex(env, 'orders:' + user.id, rec.id);
    await pushIndex(env, 'gidx:orders', rec.id, 200);
    await bumpStat(env, { revenue: price, profit: price - (Number(offer.price) || price) }); // 'orders' dihitung saat OTP masuk, bukan saat order dibuat
    try { await env.USERS.put('uo:' + user.id + ':' + String(9999999999999 - created.getTime()).padStart(13, '0') + ':' + rec.id, '1', { expirationTtl: 60 * 60 * 24 * 90 }); } catch (e) {}
    try { await env.USERS.put('pend:o:' + String(created.getTime()).padStart(13, '0') + ':' + rec.id, '1'); } catch (e) {}
    return J({ order: publicOrder(rec), balance: await getBalance(env, user.id) }, 201);
  }

  if (path === '/api/orders' && method === 'GET') {
    const idSet = new Set(((await kvGetJson(env, 'orders:' + user.id)) || []).slice(0, 80));
    try {
      const l = await env.USERS.list({ prefix: 'uo:' + user.id + ':', limit: 80 });
      for (const k of l.keys) idSet.add(k.name.split(':').pop());
    } catch (e) {}
    let recs = (await Promise.all([...idSet].map(id => kvGetJson(env, 'order:' + id).catch(() => null)))).filter(o => o && o.userId === user.id);
    recs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    recs = recs.slice(0, 50);
    // Perbarui status order yang masih menunggu OTP supaya OTP langsung muncul di daftar
    const waiting = recs.filter(o => !FINAL_ORDER.includes(o.status)).slice(0, 8);
    await Promise.all(waiting.map(async o => { try { const n = await refreshOrder(env, o, ctx); const i = recs.findIndex(x => x.id === n.id); if (i >= 0) recs[i] = n; } catch (e) {} }));
    return J({ orders: recs.map(publicOrder) });
  }

  if ((m = path.match(/^\/api\/order\/([\w-]+)\/cancel$/)) && method === 'POST') {
    const rec = await kvGetJson(env, 'order:' + m[1]);
    if (!rec || rec.userId !== user.id) return J({ message: 'Pesanan tidak ditemukan.' }, 404);
    if (rec.otpCode || rec.status === 'received') return J({ message: 'OTP sudah masuk, pesanan tidak bisa dibatalkan.' }, 400);
    if (FINAL_ORDER.includes(rec.status)) return J({ message: 'Pesanan sudah selesai.' }, 400);
    const cancelAt = rec.cancelAvailableAt ? new Date(rec.cancelAvailableAt).getTime() : new Date(rec.createdAt).getTime() + 5 * 60 * 1000;
    if (Date.now() < cancelAt) return J({ message: 'Pembatalan baru tersedia setelah 5 menit.', remainingSec: Math.ceil((cancelAt - Date.now()) / 1000) }, 400);
    const providerId = rec.providerId || rec.id;
    const r = await callProvider(env, '/api/otp/cancel/' + encodeURIComponent(providerId), { method: 'POST', auth: true });
    if (!r.data || !r.data.success) return J({ message: (r.data && r.data.message) || 'Gagal membatalkan.', code: r.data && r.data.code, remainingSec: r.data && r.data.remainingSec }, r.status >= 400 ? r.status : 400);
    rec.status = 'cancelled';
    await kvPutJson(env, 'order:' + rec.id, rec);
    if (r.data.data && r.data.data.refunded) await refundOrder(env, rec);
    return J({ order: publicOrder(rec), balance: await getBalance(env, user.id), message: rec.refunded ? 'Pesanan dibatalkan, saldo dikembalikan.' : 'Pesanan dibatalkan (tanpa refund).' });
  }

  if ((m = path.match(/^\/api\/order\/([\w-]+)$/)) && method === 'GET') {
    let rec = await kvGetJson(env, 'order:' + m[1]);
    if (!rec || rec.userId !== user.id) return J({ message: 'Pesanan tidak ditemukan.' }, 404);
    rec = await refreshOrder(env, rec, ctx);
    return J({ order: publicOrder(rec), balance: await getBalance(env, user.id) });
  }

  if (path === '/api/deposit' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const amount = Math.floor(Number(body.amount));
    const min = Number(env.MIN_DEPOSIT || 1500) || 1500;
    if (!amount || amount < min) return J({ message: 'Minimal deposit Rp' + min.toLocaleString('id-ID') + '.' }, 400);
    if (amount > 5000000) return J({ message: 'Maksimal deposit Rp5.000.000.' }, 400);
    const r = await callProvider(env, '/api/deposit/create', { method: 'POST', auth: true, body: { amount } });
    const d = r.data && r.data.data;
    if (!r.data || !r.data.success || !d || !d.depositId) return J({ message: (r.data && r.data.message) || 'Gagal membuat deposit.' }, r.status >= 400 ? r.status : 400);
    const createdAt = new Date();
    const rec = { id: String(d.depositId), userId: user.id, username: user.username, amount: Number(d.userAmount || amount), total: d.total, fee: d.fee, qrString: d.qrString || null, qrImage: d.qrImage || null, status: 'pending', credited: false, createdAt: createdAt.toISOString(), expiredAt: new Date(createdAt.getTime() + 18 * 60 * 1000).toISOString() };
    await kvPutJson(env, 'deposit:' + rec.id, rec);
    await pushIndex(env, 'deposits:' + user.id, rec.id);
    await pushIndex(env, 'gidx:deposits', rec.id, 200);
    try { await env.USERS.put('pend:d:' + String(createdAt.getTime()).padStart(13, '0') + ':' + rec.id, '1'); } catch (e) {}
    notify(ctx, env, 'deposit_pending', { username: rec.username || user.username, amount: rec.amount, depositId: rec.id });
    return J({ deposit: publicDeposit(rec) }, 201);
  }

  if (path === '/api/deposits' && method === 'GET') {
    const ids = ((await kvGetJson(env, 'deposits:' + user.id)) || []).slice(0, 30);
    const list = [];
    let refreshed = 0;
    for (const id of ids) {
      let d = await kvGetJson(env, 'deposit:' + id);
      if (!d || d.userId !== user.id) continue;
      if (d.status === 'pending' && refreshed < 5) { refreshed++; d = await refreshDeposit(env, d, ctx); }
      list.push(publicDeposit(d));
    }
    return J({ deposits: list, balance: await getBalance(env, user.id) });
  }

  if ((m = path.match(/^\/api\/deposit\/([\w-]+)\/qr$/)) && method === 'GET') {
    const d = await kvGetJson(env, 'deposit:' + m[1]);
    if (!d || d.userId !== user.id) return J({ message: 'Deposit tidak ditemukan.' }, 404);
    if (!env.ASCNOTP_API_KEY) return J({ message: 'ASCNOTP_API_KEY belum diisi.' }, 500);
    const qpath = d.qrImage && d.qrImage.startsWith('/api/deposit/qr-image/') ? d.qrImage : '/api/deposit/qr-image/' + encodeURIComponent(d.id);
    try {
      const r = await fetch(PROVIDER + qpath, { headers: { Authorization: 'Bearer ' + env.ASCNOTP_API_KEY } });
      if (!r.ok) return J({ message: 'QR tidak tersedia.' }, 502);
      return new Response(r.body, { status: 200, headers: { 'Content-Type': r.headers.get('Content-Type') || 'image/png', 'Cache-Control': 'private, max-age=300', ...getCorsHeaders(origin) } });
    } catch (e) { return J({ message: 'QR tidak tersedia.' }, 502); }
  }

  if ((m = path.match(/^\/api\/deposit\/([\w-]+)\/cancel$/)) && method === 'POST') {
    let d = await kvGetJson(env, 'deposit:' + m[1]);
    if (!d || d.userId !== user.id) return J({ message: 'Deposit tidak ditemukan.' }, 404);
    if (d.status === 'pending') {
      d.status = 'cancelled';
      await kvPutJson(env, 'deposit:' + d.id, d);
    }
    return J({ deposit: publicDeposit(d) });
  }

  if ((m = path.match(/^\/api\/deposit\/([\w-]+)$/)) && method === 'GET') {
    let d = await kvGetJson(env, 'deposit:' + m[1]);
    if (!d || d.userId !== user.id) return J({ message: 'Deposit tidak ditemukan.' }, 404);
    d = await refreshDeposit(env, d, ctx);
    return J({ deposit: publicDeposit(d), balance: await getBalance(env, user.id) });
  }

  return J({ message: 'Not found: ' + path }, 404);
}

// ============ Owner panel: API ============
async function countMembers(env) {
  let n = 0, cursor, pages = 0;
  do {
    const l = await env.USERS.list({ prefix: 'user:', limit: 1000, cursor });
    n += l.keys.length; cursor = l.list_complete ? null : l.cursor; pages++;
  } while (cursor && pages < 5);
  return { count: n, more: !!cursor };
}
const ownerOrder = o => ({ id: o.id, username: o.username, service: o.service, country: o.country, phone: o.phone, price: o.price, basePrice: o.basePrice || null, profit: o.basePrice ? o.price - o.basePrice : null, status: o.status, refunded: !!o.refunded, createdAt: o.createdAt });
const ownerDeposit = d => ({ id: d.id, username: d.username, amount: d.amount, total: d.total, fee: d.fee, status: d.status, credited: !!d.credited, createdAt: d.createdAt });
async function loadRecords(env, prefix, ids, n) {
  const out = [];
  for (const id of (ids || []).slice(0, n)) { const r = await kvGetJson(env, prefix + id); if (r) out.push(r); }
  return out;
}

async function handleOwner(request, env, ctx, path, method, origin) {
  const J = (data, status) => jsonResponse(data, status || 200, origin);

  if (path === '/api/public/settings' && method === 'GET') {
    const S = await getSettings(env);
    return J({ marquee: S.marquee, maintenance: !!S.maintenance, maintenanceMsg: S.maintenanceMsg, maintenanceOrder: !!S.maintenanceOrder, maintenanceOrderMsg: S.maintenanceOrderMsg, maintenanceDeposit: !!S.maintenanceDeposit, maintenanceDepositMsg: S.maintenanceDepositMsg });
  }
  if (!path.startsWith('/api/owner/')) return null;

  if (path === '/api/owner/login' && method === 'POST') {
    if (!env.OWNER_USERNAME || !env.OWNER_PASSWORD) return J({ message: 'OWNER_USERNAME dan OWNER_PASSWORD belum diisi di Variables Worker.' }, 503);
    const ip = request.headers.get('CF-Connecting-IP') || 'x';
    const rk = 'rl:owner:' + ip;
    const fails = parseInt((await env.USERS.get(rk)) || '0', 10) || 0;
    if (fails >= 5) return J({ message: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' }, 429);
    const body = await request.json().catch(() => ({}));
    const okU = await safeEqual(String(body.username || '').trim().toLowerCase(), String(env.OWNER_USERNAME).trim().toLowerCase());
    const okP = await safeEqual(String(body.password || ''), String(env.OWNER_PASSWORD));
    if (!(okU && okP)) {
      await env.USERS.put(rk, String(fails + 1), { expirationTtl: 900 });
      return J({ message: 'Username atau password owner salah.' }, 401);
    }
    if (fails) await env.USERS.delete(rk);
    const now = Math.floor(Date.now() / 1000);
    const token = await signPayload({ sub: 'owner', role: 'owner', username: String(env.OWNER_USERNAME), iat: now, exp: now + 12 * 3600 }, env.JWT_SECRET);
    return J({ token, owner: { username: String(env.OWNER_USERNAME) } });
  }

  const owner = await authOwner(request, env);
  if (!owner) return J({ message: 'Sesi owner tidak valid. Login ulang.' }, 401);
  const url = new URL(request.url);
  let m;

  if (path === '/api/owner/stats' && method === 'GET') {
    const [members, st, S] = await Promise.all([countMembers(env), kvGetJson(env, 'stat:total'), getSettings(env)]);
    return J({ members, stats: st || {}, maintenance: !!S.maintenance, maintenanceOrder: !!S.maintenanceOrder, maintenanceDeposit: !!S.maintenanceDeposit });
  }

  if (path === '/api/owner/members' && method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    let users = [], next = null;
    if (q) {
      let u = await kvGetJson(env, 'user:' + q);
      if (!u) u = await kvGetJson(env, 'email:' + q);
      if (u) users = [u];
    } else {
      const l = await env.USERS.list({ prefix: 'user:', limit: 15, cursor: url.searchParams.get('cursor') || undefined });
      for (const k of l.keys) { const u = await kvGetJson(env, k.name); if (u) users.push(u); }
      next = l.list_complete ? null : l.cursor;
    }
    const list = [];
    for (const u of users) list.push({ id: u.id, name: u.name, username: u.username, email: u.email || '', createdAt: u.createdAt, banned: !!u.banned, balance: await getBalance(env, u.id) });
    return J({ members: list, next });
  }

  if ((m = path.match(/^\/api\/owner\/member\/([\w.\-]+)$/)) && method === 'GET') {
    const u = await kvGetJson(env, 'user:' + m[1].toLowerCase());
    if (!u) return J({ message: 'Member tidak ditemukan.' }, 404);
    const [orders, deps, balance] = await Promise.all([
      kvGetJson(env, 'orders:' + u.id).then(ids => loadRecords(env, 'order:', ids, 12)),
      kvGetJson(env, 'deposits:' + u.id).then(ids => loadRecords(env, 'deposit:', ids, 12)),
      getBalance(env, u.id)
    ]);
    return J({ member: { id: u.id, name: u.name, username: u.username, email: u.email || '', createdAt: u.createdAt, banned: !!u.banned, balance }, orders: orders.map(ownerOrder), deposits: deps.map(ownerDeposit) });
  }

  if (path === '/api/owner/balance' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const uname = String(body.username || '').trim().toLowerCase();
    const amount = Math.trunc(Number(body.amount));
    if (!uname || !amount || Math.abs(amount) > 50000000) return J({ message: 'Username dan nominal (bukan 0, maks Rp50.000.000) wajib diisi.' }, 400);
    const u = await kvGetJson(env, 'user:' + uname);
    if (!u) return J({ message: 'Member tidak ditemukan.' }, 404);
    const cur = await getBalance(env, u.id);
    if (cur + amount < 0) return J({ message: 'Saldo member tidak boleh minus. Saldo sekarang Rp' + cur.toLocaleString('id-ID') + '.' }, 400);
    const nb = await addBalance(env, u.id, amount);
    const log = (await kvGetJson(env, 'owner:log')) || [];
    log.unshift({ t: new Date().toISOString(), type: 'balance', username: u.username, amount, note: String(body.note || '').slice(0, 120), balance: nb });
    await kvPutJson(env, 'owner:log', log.slice(0, 100));
    return J({ balance: nb });
  }

  if (path === '/api/owner/ban' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const uname = String(body.username || '').trim().toLowerCase();
    const u = await kvGetJson(env, 'user:' + uname);
    if (!u) return J({ message: 'Member tidak ditemukan.' }, 404);
    u.banned = !!body.banned;
    await kvPutJson(env, 'user:' + uname, u);
    if (u.email) await kvPutJson(env, 'email:' + u.email, u);
    if (u.banned) await env.USERS.put('ban:' + uname, '1'); else await env.USERS.delete('ban:' + uname);
    const log = (await kvGetJson(env, 'owner:log')) || [];
    log.unshift({ t: new Date().toISOString(), type: u.banned ? 'ban' : 'unban', username: u.username });
    await kvPutJson(env, 'owner:log', log.slice(0, 100));
    return J({ banned: u.banned });
  }

  if (path === '/api/owner/api-access' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const uname = String(body.username || '').trim().toLowerCase();
    const u = await kvGetJson(env, 'user:' + uname);
    if (!u) return J({ message: 'Member tidak ditemukan.' }, 404);
    const enabled = !!body.enabled;
    if (enabled) await env.USERS.delete('apioff:' + uname);
    else await env.USERS.put('apioff:' + uname, '1');
    const log = (await kvGetJson(env, 'owner:log')) || [];
    log.unshift({ t: new Date().toISOString(), type: enabled ? 'api_on' : 'api_off', username: u.username });
    await kvPutJson(env, 'owner:log', log.slice(0, 100));
    return J({ enabled });
  }

  if (path === '/api/owner/orders' && method === 'GET') {
    const recs = await loadRecords(env, 'order:', await kvGetJson(env, 'gidx:orders'), 25);
    return J({ orders: recs.map(ownerOrder) });
  }
  if (path === '/api/owner/deposits' && method === 'GET') {
    const recs = await loadRecords(env, 'deposit:', await kvGetJson(env, 'gidx:deposits'), 25);
    return J({ deposits: recs.map(ownerDeposit) });
  }
  if (path === '/api/owner/log' && method === 'GET') return J({ log: ((await kvGetJson(env, 'owner:log')) || []).slice(0, 50) });

  if (path === '/api/owner/settings' && method === 'GET') {
    SETTINGS_CACHE = { t: 0, v: null };
    const S = await getSettings(env);
    return J({ settings: S, env: { markupFlat: Number(env.MARKUP_FLAT || 0) || 0, markupPercent: Number(env.MARKUP_PERCENT || 0) || 0 } });
  }
  if (path === '/api/owner/settings' && method === 'POST') {
    const b = await request.json().catch(() => ({}));
    const num = (v, max) => (v === '' || v == null ? null : Math.max(0, Math.min(max, Number(v) || 0)));
    const cur = await getSettings(env);
    const next = {
      marquee: b.marquee != null ? String(b.marquee).trim().slice(0, 400) : cur.marquee,
      maintenance: b.maintenance != null ? !!b.maintenance : cur.maintenance,
      maintenanceMsg: b.maintenanceMsg != null ? String(b.maintenanceMsg).trim().slice(0, 200) : cur.maintenanceMsg,
      maintenanceOrder: b.maintenanceOrder != null ? !!b.maintenanceOrder : !!cur.maintenanceOrder,
      maintenanceOrderMsg: b.maintenanceOrderMsg != null ? String(b.maintenanceOrderMsg).trim().slice(0, 200) : cur.maintenanceOrderMsg,
      maintenanceDeposit: b.maintenanceDeposit != null ? !!b.maintenanceDeposit : !!cur.maintenanceDeposit,
      maintenanceDepositMsg: b.maintenanceDepositMsg != null ? String(b.maintenanceDepositMsg).trim().slice(0, 200) : cur.maintenanceDepositMsg,
      markupFlat: 'markupFlat' in b ? num(b.markupFlat, 100000) : cur.markupFlat,
      markupPercent: 'markupPercent' in b ? num(b.markupPercent, 500) : cur.markupPercent
    };
    if (!next.marquee) next.marquee = DEFAULT_SETTINGS.marquee;
    await kvPutJson(env, 'settings:site', next);
    SETTINGS_CACHE = { t: Date.now(), v: { ...DEFAULT_SETTINGS, ...next } };
    return J({ settings: next });
  }

  return J({ message: 'Not found: ' + path }, 404);
}

// =====================================================================
// API RESELLER (BARU): API key per user + endpoint /api/v1/*
// Semua logika order/deposit/refund memakai fungsi web yang sudah ada (handleApp),
// jadi saldo, markup, maintenance, ban, dan notif Telegram satu aturan dengan web.
// Data baru di tabel kv:  apikey:<hash>  apikeys:<userId>  apioff:<username>
//                         rl:api:<keyId>:<menit>  pend:o:*  pend:d:*
// =====================================================================
var API_KEY_RE = /^wot_[a-f0-9]{48}$/;
var API_MAX_KEYS = 3;
var API_RATE_PER_MIN = 60;
var API_MAX_ACTIVE_ORDERS = 10;
var API_MAX_PENDING_DEPOSITS = 3;
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function apiKeyFromRequest(request) {
  const h = (request.headers.get("X-API-Key") || request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return API_KEY_RE.test(h) ? h : null;
}
async function authApiKey(request, env) {
  const key = apiKeyFromRequest(request);
  if (!key) return null;
  const rec = await kvGetJson(env, "apikey:" + await sha256Hex(key));
  if (!rec) return null;
  const uname = String(rec.username || "").toLowerCase();
  if (await env.USERS.get("ban:" + uname)) return { banned: true };
  if (await env.USERS.get("apioff:" + uname)) return { disabled: true };
  return { id: rec.userId, username: rec.username, keyId: rec.id };
}
async function apiRateLimit(env, keyId) {
  if (!env.DB) return { ok: true };
  const nowS = Math.floor(Date.now() / 1e3);
  const win = Math.floor(Date.now() / 6e4);
  const r = await env.DB.prepare("INSERT INTO kv (key, value, exp) VALUES (?1, '1', ?2) ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(COALESCE(value,'0') AS INTEGER) + 1 AS TEXT) RETURNING value").bind("rl:api:" + keyId + ":" + win, nowS + 180).first();
  if (Math.random() < 0.01) {
    try {
      await env.DB.prepare("DELETE FROM kv WHERE key >= 'rl:api:' AND key < 'rl:api;' AND exp IS NOT NULL AND exp < ?1").bind(nowS).run();
    } catch (e) {
    }
  }
  const n = parseInt(r && r.value, 10) || 1;
  return { ok: n <= API_RATE_PER_MIN, retryAfter: 60 - nowS % 60 };
}
async function apiActiveOrders(env, userId) {
  const ids = (await kvGetJson(env, "orders:" + userId) || []).slice(0, 15);
  let n = 0;
  for (const id of ids) {
    const o = await kvGetJson(env, "order:" + id).catch(() => null);
    if (o && o.userId === userId && !FINAL_ORDER.includes(o.status)) n++;
  }
  return n;
}
async function apiPendingDeposits(env, userId) {
  const ids = (await kvGetJson(env, "deposits:" + userId) || []).slice(0, 8);
  let n = 0;
  for (const id of ids) {
    const d = await kvGetJson(env, "deposit:" + id).catch(() => null);
    if (d && d.userId === userId && d.status === "pending" && (!d.expiredAt || Date.now() < new Date(d.expiredAt).getTime())) n++;
  }
  return n;
}
async function handleApiKeys(request, env, ctx, path, method, origin) {
  if (!path.startsWith("/api/apikey/")) return null;
  const J = (data, status) => jsonResponse(data, status || 200, origin);
  const user = await authUser(request, env);
  if (!user) return J({ ok: false, error: "Sesi tidak valid. Silakan login ulang." }, 401);
  if (user.banned) return J({ ok: false, error: "Akun kamu diblokir. Hubungi admin." }, 403);
  const uname = String(user.username || "").toLowerCase();
  const listKey = "apikeys:" + user.id;
  let m;
  if (path === "/api/apikey/list" && method === "GET") {
    const enabled = !await env.USERS.get("apioff:" + uname);
    const keys = (await kvGetJson(env, listKey) || []).filter((k) => k.active).map((k) => ({ id: k.id, key_prefix: k.prefix, is_active: 1, created_at: k.createdAt }));
    return J({ ok: true, data: { enabled, keys } });
  }
  if (path === "/api/apikey/create" && method === "POST") {
    if (await env.USERS.get("apioff:" + uname)) return J({ ok: false, code: "API_DISABLED", error: "Akses API untuk akunmu sedang dinonaktifkan." }, 403);
    const list = await kvGetJson(env, listKey) || [];
    if (list.filter((k) => k.active).length >= API_MAX_KEYS) return J({ ok: false, code: "KEY_LIMIT", error: "Maksimal " + API_MAX_KEYS + " API key aktif. Hapus salah satu dulu." }, 400);
    const raw = "wot_" + Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");
    const hash = await sha256Hex(raw);
    const id = crypto.randomUUID().slice(0, 8);
    const createdAt = Date.now();
    await kvPutJson(env, "apikey:" + hash, { id, userId: user.id, username: user.username, createdAt });
    list.unshift({ id, prefix: raw.slice(0, 8), hash, createdAt, active: true });
    const keep = list.filter((k) => k.active).concat(list.filter((k) => !k.active).slice(0, 17));
    await kvPutJson(env, listKey, keep);
    return J({ ok: true, data: { key: raw, note: "Simpan sekarang, key ini tidak akan ditampilkan lagi." } });
  }
  if ((m = path.match(/^\/api\/apikey\/revoke\/([\w-]+)$/)) && method === "POST") {
    const list = await kvGetJson(env, listKey) || [];
    const k = list.find((x) => x.id === m[1] && x.active);
    if (!k) return J({ ok: false, error: "API key tidak ditemukan." }, 404);
    k.active = false;
    await env.USERS.delete("apikey:" + k.hash);
    await kvPutJson(env, listKey, list);
    return J({ ok: true });
  }
  return J({ ok: false, error: "Not found: " + path }, 404);
}
async function handleApiV1(request, env, ctx, path, method, origin) {
  const hdr = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };
  const out = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: hdr });
  const fail = (status, code, error, extra) => out(Object.assign({ ok: false, code, error }, extra || {}), status);
  const user = await authApiKey(request, env);
  if (!user) return fail(401, "UNAUTHORIZED", "API key tidak valid.");
  if (user.banned) return fail(403, "BANNED", "Akun kamu diblokir. Hubungi admin.");
  if (user.disabled) return fail(403, "API_DISABLED", "Akses API untuk akun ini dinonaktifkan.");
  const rl = await apiRateLimit(env, user.keyId);
  if (!rl.ok) return fail(429, "RATE_LIMITED", "Terlalu banyak request (maksimal " + API_RATE_PER_MIN + " per menit).", { retryAfter: rl.retryAfter });
  const sub = path.replace(/^\/api\/v1/, "") || "/";
  let inner = null, m, raw = false;
  if (method === "GET" && sub === "/balance") inner = "/api/balance";
  else if (method === "GET" && sub === "/services") inner = "/api/otp/services";
  else if (method === "GET" && sub === "/countries") inner = "/api/otp/countries";
  else if (method === "GET" && sub === "/operators") inner = "/api/otp/operators";
  else if (method === "GET" && sub === "/orders") inner = "/api/orders";
  else if (method === "GET" && sub === "/deposits") inner = "/api/deposits";
  else if (method === "POST" && sub === "/order") {
    if (await apiActiveOrders(env, user.id) >= API_MAX_ACTIVE_ORDERS) return fail(429, "TOO_MANY_ACTIVE_ORDERS", "Maksimal " + API_MAX_ACTIVE_ORDERS + " order aktif sekaligus.");
    inner = "/api/order";
  } else if (method === "POST" && sub === "/deposit") {
    if (await apiPendingDeposits(env, user.id) >= API_MAX_PENDING_DEPOSITS) return fail(429, "TOO_MANY_PENDING_DEPOSITS", "Masih ada " + API_MAX_PENDING_DEPOSITS + " deposit yang belum dibayar. Bayar atau tunggu kedaluwarsa dulu.");
    inner = "/api/deposit";
  } else if (method === "GET" && (m = sub.match(/^\/order\/([\w-]+)$/))) inner = "/api/order/" + m[1];
  else if (method === "POST" && (m = sub.match(/^\/order\/([\w-]+)\/cancel$/))) inner = "/api/order/" + m[1] + "/cancel";
  else if (method === "GET" && (m = sub.match(/^\/deposit\/([\w-]+)\/qr$/))) {
    inner = "/api/deposit/" + m[1] + "/qr";
    raw = true;
  } else if (method === "GET" && (m = sub.match(/^\/deposit\/([\w-]+)$/))) inner = "/api/deposit/" + m[1];
  if (!inner) return fail(404, "NOT_FOUND", "Endpoint tidak ditemukan.");
  let res;
  try {
    res = await handleApp(request, env, ctx, inner, method, origin, user);
  } catch (e) {
    console.error("[api v1] " + (e && e.message));
    return fail(500, "INTERNAL", "Terjadi kesalahan server.");
  }
  if (raw && res.status === 200) return res;
  const text = await res.text();
  let j;
  try {
    j = JSON.parse(text);
  } catch (e) {
    j = { message: text.slice(0, 200) };
  }
  if (res.status < 400) return out(Object.assign({ ok: true }, j), res.status);
  const codes = { 400: "BAD_REQUEST", 401: "UNAUTHORIZED", 402: "INSUFFICIENT_BALANCE", 403: "FORBIDDEN", 404: "NOT_FOUND", 429: "TOO_MANY_REQUESTS", 502: "PROVIDER_ERROR", 503: "MAINTENANCE" };
  const extra = {};
  if (j.remainingSec != null) extra.remainingSec = j.remainingSec;
  if (j.balance != null) extra.balance = j.balance;
  if (j.refunded) extra.refunded = true;
  return fail(res.status, j.code || (j.remainingSec != null ? "CANCEL_LOCKED" : codes[res.status] || "ERROR"), j.message || "Terjadi kesalahan.", extra);
}
// Dijalankan Cron tiap menit: order yang kedaluwarsa dibatalkan + di-refund,
// dan deposit yang sudah dibayar dikreditkan walau user sudah menutup halaman.
async function sweepPending(env, ctx) {
  const DAY = 24 * 3600 * 1e3;
  const lo = await env.USERS.list({ prefix: "pend:o:", limit: 3 });
  for (const k of lo.keys) {
    try {
      const id = k.name.split(":").pop();
      const rec = await kvGetJson(env, "order:" + id);
      if (!rec || FINAL_ORDER.includes(rec.status)) {
        await env.USERS.delete(k.name);
        continue;
      }
      const created = new Date(rec.createdAt).getTime();
      if (Date.now() - created > DAY) {
        await env.USERS.delete(k.name);
        continue;
      }
      const exp = rec.expiredAt ? new Date(rec.expiredAt).getTime() : created + 15 * 60 * 1e3;
      if (Date.now() < exp) break;
      const n = await refreshOrder(env, rec, ctx);
      if (FINAL_ORDER.includes(n.status)) await env.USERS.delete(k.name);
    } catch (e) {
      console.error("[sweep order] " + (e && e.message));
    }
  }
  const ld = await env.USERS.list({ prefix: "pend:d:", limit: 12 });
  const dk = ld.keys;
  const st = dk.length ? Math.floor(Date.now() / 6e4) % dk.length : 0;
  for (const k of dk.slice(st).concat(dk.slice(0, st)).slice(0, 4)) {
    try {
      const id = k.name.split(":").pop();
      const rec = await kvGetJson(env, "deposit:" + id);
      if (!rec || rec.status !== "pending") {
        await env.USERS.delete(k.name);
        continue;
      }
      const n = await refreshDeposit(env, rec, ctx);
      if (n.status !== "pending") await env.USERS.delete(k.name);
    } catch (e) {
      console.error("[sweep deposit] " + (e && e.message));
    }
  }
}

// =====================================================================
// LEADERBOARD (BARU): Top Deposit & Top Order, dihitung dari data yang sudah ada
// (deposit berstatus success, order berstatus received). Hasil di-cache 5 menit.
// =====================================================================
var LB_TTL = 300;
function lbCutoff(period) {
  if (period === "week") return new Date(Date.now() - 7 * 864e5).toISOString();
  if (period === "month") return new Date(Date.now() - 30 * 864e5).toISOString();
  return "";
}
async function lbRows(env, type, period) {
  if (!env.DB) return { t: Date.now(), rows: [] };
  const ck = "lb:cache:" + type + ":" + period;
  try {
    const hit = await kvGetJson(env, ck);
    if (hit && Array.isArray(hit.rows)) return hit;
  } catch (e) {
  }
  const q = type === "deposit"
    ? "SELECT json_extract(value,'$.userId') AS uid, MAX(json_extract(value,'$.username')) AS u, CAST(ROUND(SUM(json_extract(value,'$.amount'))) AS INTEGER) AS v, COUNT(*) AS n FROM kv WHERE key >= 'deposit:' AND key < 'deposit;' AND value IS NOT NULL AND json_valid(value) AND json_extract(value,'$.status') = 'success' AND COALESCE(json_extract(value,'$.createdAt'),'') >= ?1 GROUP BY uid ORDER BY v DESC, n DESC LIMIT 200"
    : "SELECT json_extract(value,'$.userId') AS uid, MAX(json_extract(value,'$.username')) AS u, COUNT(*) AS v, CAST(ROUND(SUM(json_extract(value,'$.price'))) AS INTEGER) AS n FROM kv WHERE key >= 'order:' AND key < 'order;' AND value IS NOT NULL AND json_valid(value) AND json_extract(value,'$.status') = 'received' AND COALESCE(json_extract(value,'$.createdAt'),'') >= ?1 GROUP BY uid ORDER BY v DESC, n DESC LIMIT 200";
  const rs = await env.DB.prepare(q).bind(lbCutoff(period)).all();
  const rows = (rs.results || []).filter((r) => r.uid && Number(r.v) > 0).map((r) => ({ uid: String(r.uid), name: maskUser(r.u), v: Number(r.v) || 0, n: Number(r.n) || 0 }));
  const out = { t: Date.now(), rows };
  try {
    await env.USERS.put(ck, JSON.stringify(out), { expirationTtl: LB_TTL });
  } catch (e) {
  }
  return out;
}

export default {
  async scheduled(event, env, ctx) {
    if (!env.JWT_SECRET) return;
    env = Object.assign(Object.create(env), { USERS: makeStore(env) });
    env = withSettings(env, await getSettings(env));
    ctx.waitUntil(sweepPending(env, ctx));
  },
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const cors = getCorsHeaders(origin);
    const JWT_SECRET = env.JWT_SECRET;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (!JWT_SECRET || JWT_SECRET.length < 32) {
      return jsonResponse({ message: 'ERROR: JWT_SECRET belum diisi minimal 32 karakter di Variables Worker.' }, 500, origin);
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    env = Object.assign(Object.create(env), { USERS: makeStore(env) });
    const ownerRes = await handleOwner(request, env, ctx, path, method, origin);
    if (ownerRes) return ownerRes;
    env = withSettings(env, await getSettings(env));

    if (path === '/api/health' && method === 'GET') {
      return jsonResponse({ ok: true, time: new Date().toISOString() }, 200, origin);
    }

    if (path === '/api/notify-test' && method === 'GET') {
      if (!env.ADMIN_KEY || url.searchParams.get('key') !== env.ADMIN_KEY) return jsonResponse({ message: 'Tidak diizinkan. Isi ADMIN_KEY di Variables Worker lalu panggil dengan ?key=ISI_ADMIN_KEY.' }, 403, origin);
      const out = {};
      const send = async (label, chatId) => {
        if (!env.TELEGRAM_BOT_TOKEN) { out[label] = 'GAGAL: TELEGRAM_BOT_TOKEN belum diisi'; return; }
        if (!chatId) { out[label] = 'GAGAL: chat id belum diisi (' + (label === 'channel' ? 'TELEGRAM_CHANNEL_ID' : 'OWNER_TELEGRAM_ID') + ')'; return; }
        try {
          const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text: 'Tes notifikasi WARUNG OTP (' + label + ') - ' + tgTime() }) });
          const j = await r.json().catch(() => ({}));
          out[label] = r.ok ? 'OK, pesan terkirim' : 'GAGAL: ' + (j.description || ('HTTP ' + r.status));
        } catch (e) { out[label] = 'GAGAL: ' + e.message; }
      };
      await send('channel', env.TELEGRAM_CHANNEL_ID);
      await send('owner', env.OWNER_TELEGRAM_ID);
      out.flags = { order: tgOn(env, 'ENABLE_ORDER_SUCCESS_NOTIFY'), depositPending: tgOn(env, 'ENABLE_DEPOSIT_PENDING_NOTIFY'), deposit: tgOn(env, 'ENABLE_DEPOSIT_SUCCESS_NOTIFY'), member: tgOn(env, 'ENABLE_NEW_MEMBER_NOTIFY') };
      return jsonResponse(out, 200, origin);
    }

    if (path === '/api/public-stats' && method === 'GET') {
      if (!PUB_CACHE.v || Date.now() - PUB_CACHE.t > 60000) {
        let st = {}, m = 0;
        try { st = (await kvGetJson(env, 'stat:total')) || {}; } catch (e) { }
        try { m = (await countMembers(env)).count; } catch (e) { }
        PUB_CACHE = { t: Date.now(), v: { orders: Number(st.orders) || 0, members: m } };
      }
      return jsonResponse(PUB_CACHE.v, 200, origin);
    }

    if (path === '/api/migrate-kv' && method === 'GET') {
      if (!env.ADMIN_KEY || url.searchParams.get('key') !== env.ADMIN_KEY) return jsonResponse({ message: 'Tidak diizinkan. Pakai ?key=ISI_ADMIN_KEY.' }, 403, origin);
      if (!env.DB || !env.USERS.old) return jsonResponse({ message: 'Binding DB (D1) atau KV lama belum terpasang.' }, 400, origin);
      const l = await env.USERS.old.list({ limit: 20, cursor: url.searchParams.get('cursor') || undefined });
      const stmts = [];
      for (const k of l.keys) {
        const v = await env.USERS.old.get(k.name);
        if (v === null) continue;
        stmts.push(env.DB.prepare('INSERT OR IGNORE INTO kv (key, value, exp) VALUES (?1, ?2, ?3)').bind(k.name, v, k.expiration || null));
      }
      if (stmts.length) await env.DB.batch(stmts);
      const done = !!l.list_complete;
      return jsonResponse({ copied: stmts.length, done, nextUrl: done ? null : url.origin + '/api/migrate-kv?key=' + encodeURIComponent(url.searchParams.get('key')) + '&cursor=' + encodeURIComponent(l.cursor) }, 200, origin);
    }

    if (path === '/api/register' && method === 'POST') {
      try {
        const body = await request.json();
        const name = (body.name || '').trim();
        const username = (body.username || '').trim().toLowerCase();
        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';
        if (!username || !password) return jsonResponse({ message: 'Username dan password wajib diisi.' }, 400, origin);
        if (password.length < 6) return jsonResponse({ message: 'Password minimal 6 karakter.' }, 400, origin);
        const existing = await env.USERS.get('user:' + username);
        if (existing) return jsonResponse({ message: 'Username sudah dipakai.' }, 400, origin);
        if (email) {
          const existingEmail = await env.USERS.get('email:' + email);
          if (existingEmail) return jsonResponse({ message: 'Email sudah dipakai.' }, 400, origin);
        }
        const id = crypto.randomUUID();
        const hashed = await hashPassword(password);
        const user = { id, name: name || username, username, email, pass: hashed, createdAt: new Date().toISOString() };
        await env.USERS.put('user:' + username, JSON.stringify(user));
        if (email) await env.USERS.put('email:' + email, JSON.stringify(user));
        notify(ctx, env, 'member', { name: user.name, username: user.username, email: user.email });
        const token = await makeToken(user, JWT_SECRET);
        const safeUser = { id: user.id, name: user.name, username: user.username, email: user.email, createdAt: user.createdAt };
        return jsonResponse({ message: 'Registrasi berhasil', user: safeUser, token }, 201, origin);
      } catch (e) { return jsonResponse({ message: 'Registrasi gagal: ' + e.message }, 400, origin); }
    }

    if (path === '/api/login' && method === 'POST') {
      try {
        const body = await request.json();
        const usernameOrEmail = (body.usernameOrEmail || body.username || body.email || '').trim().toLowerCase();
        const password = body.password || '';
        if (!usernameOrEmail || !password) return jsonResponse({ message: 'Username/email dan password wajib.' }, 400, origin);
        let userStr = await env.USERS.get('user:' + usernameOrEmail);
        if (!userStr) userStr = await env.USERS.get('email:' + usernameOrEmail);
        if (!userStr) return jsonResponse({ message: 'Username/email atau password salah.' }, 401, origin);
        const user = JSON.parse(userStr);
        const hashed = await hashPassword(password);
        if (user.pass !== hashed) return jsonResponse({ message: 'Username/email atau password salah.' }, 401, origin);
        if (user.banned || await env.USERS.get('ban:' + String(user.username).toLowerCase())) return jsonResponse({ message: 'Akun kamu diblokir. Hubungi admin.' }, 403, origin);
        const token = await makeToken(user, JWT_SECRET);
        const safeUser = { id: user.id, name: user.name, username: user.username, email: user.email, createdAt: user.createdAt };
        return jsonResponse({ message: 'Login berhasil', user: safeUser, token }, 200, origin);
      } catch (e) { return jsonResponse({ message: 'Login gagal.' }, 400, origin); }
    }

    if (path === '/api/me' && method === 'GET') {
      const authHeader = request.headers.get('Authorization') || '';
      const token = authHeader.replace(/^Bearer\s+/i, '');
      if (!token) return jsonResponse({ message: 'Token tidak ada.' }, 401, origin);
      const payload = await verifyToken(token, JWT_SECRET);
      if (!payload || payload.role) return jsonResponse({ message: 'Sesi tidak valid. Silakan login ulang.' }, 401, origin);
      if (await env.USERS.get('ban:' + payload.username.toLowerCase())) return jsonResponse({ message: 'Akun kamu diblokir. Hubungi admin.' }, 403, origin);
      const userStr = await env.USERS.get('user:' + payload.username.toLowerCase());
      if (!userStr) return jsonResponse({ message: 'User tidak ditemukan.' }, 401, origin);
      const user = JSON.parse(userStr);
      const safeUser = { id: user.id, name: user.name, username: user.username, email: user.email, createdAt: user.createdAt };
      return jsonResponse({ user: safeUser }, 200, origin);
    }

    if (path.startsWith('/api/v1/')) return handleApiV1(request, env, ctx, path, method, origin);
    const keyRes = await handleApiKeys(request, env, ctx, path, method, origin);
    if (keyRes) return keyRes;

    const appRes = await handleApp(request, env, ctx, path, method, origin);
    if (appRes) return appRes;

    return jsonResponse({ message: 'Not found: ' + path }, 404, origin);
  }
};