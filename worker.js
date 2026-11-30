const ALLOWED_ORIGINS = ['https://market-otp.my.id', 'https://market-otp.anakjbstore54.worker.dev', 'http://localhost:3071'];

function getCorsHeaders(origin) {
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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
const tgOn = (env, name) => String(env[name] == null ? 'true' : env[name]).toLowerCase() === 'true';

async function tgSend(env, chatId, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !chatId) return;
  const body = { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (env.WEBSITE_URL) body.reply_markup = { inline_keyboard: [[{ text: '🌐 BUKA WEBSITE WARUNG OTP', url: env.WEBSITE_URL }]] };
  try {
    await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) { /* notifikasi gagal tidak boleh mengganggu transaksi */ }
}

function notify(ctx, env, kind, d) {
  let p = null;
  if (kind === 'order' && tgOn(env, 'ENABLE_ORDER_SUCCESS_NOTIFY')) {
    p = tgSend(env, env.TELEGRAM_CHANNEL_ID, `<b>𝗪𝗔𝗥𝗨𝗡𝗚 𝗢𝗧𝗣 · 𝗢𝗥𝗗𝗘𝗥</b>\n━━━━━━━━━━━━━━\n📱 <b>ORDER NOKOS BERHASIL</b>\n👤 User: ${tgEsc(d.username)}\n🌍 Negara: ${tgEsc(d.country)}\n📦 Layanan: ${tgEsc(d.service)}\n💵 Harga: <b>Rp${Number(d.price).toLocaleString('id-ID')}</b>\n📞 Nomor: <code>${tgEsc(maskPhone(d.phone))}</code>\n🧾 Order: <code>${tgEsc(d.orderId)}</code>\n🕒 ${tgTime()}\n━━━━━━━━━━━━━━`);
  } else if (kind === 'deposit' && tgOn(env, 'ENABLE_DEPOSIT_SUCCESS_NOTIFY')) {
    p = tgSend(env, env.TELEGRAM_CHANNEL_ID, `<b>𝗪𝗔𝗥𝗨𝗡𝗚 𝗢𝗧𝗣 · 𝗗𝗘𝗣𝗢𝗦𝗜𝗧</b>\n━━━━━━━━━━━━━━\n💰 <b>DEPOSIT BERHASIL</b>\n👤 User: ${tgEsc(d.username)}\n💵 Nominal: <b>Rp${Number(d.amount).toLocaleString('id-ID')}</b>\n💳 Metode: QRIS\n🧾 Trx: <code>${tgEsc(d.depositId)}</code>\n🕒 ${tgTime()}\n━━━━━━━━━━━━━━`);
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

function sellPrice(env, base) {
  const flat = Number(env.MARKUP_FLAT || 0) || 0;
  const pct = Number(env.MARKUP_PERCENT || 0) || 0;
  return Math.ceil(Number(base) + flat + (Number(base) * pct) / 100);
}

async function kvGetJson(env, key) { const s = await env.USERS.get(key); return s ? JSON.parse(s) : null; }
async function kvPutJson(env, key, val) { await env.USERS.put(key, JSON.stringify(val)); }
async function getBalance(env, uid) { return parseInt((await env.USERS.get('balance:' + uid)) || '0', 10) || 0; }
async function addBalance(env, uid, delta) {
  const b = (await getBalance(env, uid)) + delta;
  await env.USERS.put('balance:' + uid, String(b));
  return b;
}
async function pushIndex(env, key, id) {
  const arr = (await kvGetJson(env, key)) || [];
  arr.unshift(id);
  await kvPutJson(env, key, arr.slice(0, 100));
}

async function authUser(request, env) {
  const h = request.headers.get('Authorization') || '';
  const t = h.replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const p = await verifyToken(t, env.JWT_SECRET);
  return p ? { id: p.sub, username: p.username } : null;
}

function publicOrder(o) {
  return { id: o.id, phone: o.phone, service: o.service, country: o.country, price: o.price, status: o.status, otpCode: o.otpCode || null, otpMsg: o.otpMsg || null, refunded: !!o.refunded, createdAt: o.createdAt, expiredAt: o.expiredAt || null, cancelAvailableAt: o.cancelAvailableAt || null };
}
function publicDeposit(d) {
  return { id: d.id, amount: d.amount, total: d.total, fee: d.fee, status: d.status, credited: !!d.credited, qrString: d.qrString || null, createdAt: d.createdAt, expiredAt: d.expiredAt || null };
}

async function refundOrder(env, rec) {
  if (rec.refunded) return;
  rec.refunded = true;
  await kvPutJson(env, 'order:' + rec.id, rec);
  await addBalance(env, rec.userId, rec.price);
}

async function refreshOrder(env, rec) {
  if (FINAL_ORDER.includes(rec.status)) return rec;
  const now = Date.now();
  const createdAt = new Date(rec.createdAt).getTime();
  if (!rec.expiredAt) rec.expiredAt = new Date(createdAt + 15 * 60 * 1000).toISOString();
  if (now >= new Date(rec.expiredAt).getTime()) {
    const cancel = await callProvider(env, '/api/otp/cancel/' + encodeURIComponent(rec.id), { method: 'POST', auth: true });
    if (cancel.data && cancel.data.success) {
      rec.status = 'expired';
      if (cancel.data.data && cancel.data.data.refunded) await refundOrder(env, rec);
      await kvPutJson(env, 'order:' + rec.id, rec);
      return rec;
    }
  }
  const r = await callProvider(env, '/api/otp/status/' + encodeURIComponent(rec.id), { auth: true });
  if (!r.data || !r.data.success) { await kvPutJson(env, 'order:' + rec.id, rec); return rec; }
  const d = r.data.data || {};
  const st = String(d.status || '').toLowerCase();
  if (d.otpCode || d.otpMsg || st === 'received') {
    rec.otpCode = d.otpCode || null;
    rec.otpMsg = d.otpMsg || null;
    rec.status = 'received';
  } else if (['cancelled', 'canceled', 'expired', 'refunded', 'failed'].includes(st)) {
    rec.status = st === 'expired' ? 'expired' : 'cancelled';
    await refundOrder(env, rec);
  } else if (st) rec.status = st;
  await kvPutJson(env, 'order:' + rec.id, rec);
  return rec;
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
    if (!rec.credited) {
      rec.credited = true;
      rec.status = 'success';
      await kvPutJson(env, 'deposit:' + rec.id, rec);
      await addBalance(env, rec.userId, rec.amount);
      notify(ctx, env, 'deposit', { username: rec.username || rec.userId, amount: rec.amount, depositId: rec.id });
    }
  } else if (['expired', 'cancelled', 'canceled', 'failed'].includes(st)) {
    rec.status = st === 'canceled' ? 'cancelled' : st;
    await kvPutJson(env, 'deposit:' + rec.id, rec);
  }
  return rec;
}

async function handleApp(request, env, ctx, path, method, origin) {
  const isApp = path.startsWith('/api/otp/') || path === '/api/balance' || path === '/api/orders' || path === '/api/deposits' || /^\/api\/(order|deposit)(\/|$)/.test(path);
  if (!isApp) return null;
  const user = await authUser(request, env);
  if (!user) return jsonResponse({ message: 'Sesi tidak valid. Silakan login ulang.' }, 401, origin);
  const J = (data, status) => jsonResponse(data, status || 200, origin);
  const url = new URL(request.url);
  let m;

  if (path === '/api/balance' && method === 'GET') return J({ balance: await getBalance(env, user.id) });

  if (path === '/api/otp/services' && method === 'GET') {
    const r = await callProvider(env, '/api/otp/services');
    return J(r.data, r.status);
  }
  if (path === '/api/otp/countries' && method === 'GET') {
    const sid = url.searchParams.get('serviceId') || '';
    if (!sid) return J({ message: 'serviceId wajib.' }, 400);
    const r = await callProvider(env, '/api/otp/countries?serviceId=' + encodeURIComponent(sid));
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
    const c = await callProvider(env, '/api/otp/countries?serviceId=' + encodeURIComponent(serviceId));
    if (!c.data || !c.data.success) return J({ message: (c.data && c.data.message) || 'Gagal mengambil harga.' }, 502);
    let offer = null, countryName = '';
    for (const country of c.data.data || []) {
      for (const o of country.pricelist || []) { if (o.offerId === offerId) { offer = o; countryName = country.name; } }
    }
    if (!offer || !offer.available || !(offer.stock > 0)) return J({ message: 'Stok nomor sedang kosong.' }, 400);
    const price = sellPrice(env, offer.price);
    const bal = await getBalance(env, user.id);
    if (bal < price) return J({ message: 'Saldo tidak cukup. Harga Rp' + price.toLocaleString('id-ID') + ', saldo kamu Rp' + bal.toLocaleString('id-ID') + '.' }, 402);
    await addBalance(env, user.id, -price);
    const reqBody = { serviceId, serviceName: String(body.serviceName || '').slice(0, 60), countryId: offerId, countryName };
    if (offer.hasOperators) reqBody.operator = String(body.operator || 'any');
    const pr = await callProvider(env, '/api/otp/order', { method: 'POST', auth: true, body: reqBody });
    const od = pr.data && pr.data.data;
    if (!pr.data || !pr.data.success || !od || !od.orderId) {
      await addBalance(env, user.id, price);
      return J({ message: (pr.data && pr.data.message) || 'Order gagal. Saldo dikembalikan.' }, pr.status >= 400 ? pr.status : 400);
    }
    const created = new Date();
    const rec = { id: String(od.orderId), userId: user.id, username: user.username, phone: od.phone, service: od.service || serviceId, serviceId, country: od.country || countryName, price, basePrice: offer.price, status: od.status || 'waiting', otpCode: null, otpMsg: null, refunded: false, createdAt: created.toISOString(), cancelAvailableAt: new Date(created.getTime() + 5 * 60 * 1000).toISOString(), expiredAt: new Date(created.getTime() + 15 * 60 * 1000).toISOString() };
    await kvPutJson(env, 'order:' + rec.id, rec);
    await pushIndex(env, 'orders:' + user.id, rec.id);
    notify(ctx, env, 'order', { username: user.username, country: rec.country, service: rec.service, price: rec.price, phone: rec.phone, orderId: rec.id });
    return J({ order: publicOrder(rec), balance: await getBalance(env, user.id) }, 201);
  }

  if (path === '/api/orders' && method === 'GET') {
    const ids = ((await kvGetJson(env, 'orders:' + user.id)) || []).slice(0, 50);
    const list = [];
    for (const id of ids) { const o = await kvGetJson(env, 'order:' + id); if (o && o.userId === user.id) list.push(publicOrder(o)); }
    return J({ orders: list });
  }

  if ((m = path.match(/^\/api\/order\/([\w-]+)\/cancel$/)) && method === 'POST') {
    const rec = await kvGetJson(env, 'order:' + m[1]);
    if (!rec || rec.userId !== user.id) return J({ message: 'Pesanan tidak ditemukan.' }, 404);
    if (rec.otpCode || rec.status === 'received') return J({ message: 'OTP sudah masuk, pesanan tidak bisa dibatalkan.' }, 400);
    if (FINAL_ORDER.includes(rec.status)) return J({ message: 'Pesanan sudah selesai.' }, 400);
    const cancelAt = rec.cancelAvailableAt ? new Date(rec.cancelAvailableAt).getTime() : new Date(rec.createdAt).getTime() + 5 * 60 * 1000;
    if (Date.now() < cancelAt) return J({ message: 'Pembatalan baru tersedia setelah 5 menit.', remainingSec: Math.ceil((cancelAt - Date.now()) / 1000) }, 400);
    const r = await callProvider(env, '/api/otp/cancel/' + encodeURIComponent(rec.id), { method: 'POST', auth: true });
    if (!r.data || !r.data.success) return J({ message: (r.data && r.data.message) || 'Gagal membatalkan.', code: r.data && r.data.code, remainingSec: r.data && r.data.remainingSec }, r.status >= 400 ? r.status : 400);
    rec.status = 'cancelled';
    await kvPutJson(env, 'order:' + rec.id, rec);
    if (r.data.data && r.data.data.refunded) await refundOrder(env, rec);
    return J({ order: publicOrder(rec), balance: await getBalance(env, user.id), message: rec.refunded ? 'Pesanan dibatalkan, saldo dikembalikan.' : 'Pesanan dibatalkan (tanpa refund).' });
  }

  if ((m = path.match(/^\/api\/order\/([\w-]+)$/)) && method === 'GET') {
    let rec = await kvGetJson(env, 'order:' + m[1]);
    if (!rec || rec.userId !== user.id) return J({ message: 'Pesanan tidak ditemukan.' }, 404);
    rec = await refreshOrder(env, rec);
    return J({ order: publicOrder(rec), balance: await getBalance(env, user.id) });
  }

  if (path === '/api/deposit' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const amount = Math.floor(Number(body.amount));
    const min = Number(env.MIN_DEPOSIT || 2000) || 2000;
    if (!amount || amount < min) return J({ message: 'Minimal deposit Rp' + min.toLocaleString('id-ID') + '.' }, 400);
    if (amount > 5000000) return J({ message: 'Maksimal deposit Rp5.000.000.' }, 400);
    const r = await callProvider(env, '/api/deposit/create', { method: 'POST', auth: true, body: { amount } });
    const d = r.data && r.data.data;
    if (!r.data || !r.data.success || !d || !d.depositId) return J({ message: (r.data && r.data.message) || 'Gagal membuat deposit.' }, r.status >= 400 ? r.status : 400);
    const createdAt = new Date();
    const rec = { id: String(d.depositId), userId: user.id, username: user.username, amount: Number(d.userAmount || amount), total: d.total, fee: d.fee, qrString: d.qrString || null, qrImage: d.qrImage || null, status: 'pending', credited: false, createdAt: createdAt.toISOString(), expiredAt: new Date(createdAt.getTime() + 18 * 60 * 1000).toISOString() };
    await kvPutJson(env, 'deposit:' + rec.id, rec);
    await pushIndex(env, 'deposits:' + user.id, rec.id);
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

export default {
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

    if (path === '/api/health' && method === 'GET') {
      return jsonResponse({ ok: true, time: new Date().toISOString() }, 200, origin);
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
      if (!payload) return jsonResponse({ message: 'Sesi tidak valid. Silakan login ulang.' }, 401, origin);
      const userStr = await env.USERS.get('user:' + payload.username.toLowerCase());
      if (!userStr) return jsonResponse({ message: 'User tidak ditemukan.' }, 401, origin);
      const user = JSON.parse(userStr);
      const safeUser = { id: user.id, name: user.name, username: user.username, email: user.email, createdAt: user.createdAt };
      return jsonResponse({ user: safeUser }, 200, origin);
    }

    const appRes = await handleApp(request, env, ctx, path, method, origin);
    if (appRes) return appRes;

    return jsonResponse({ message: 'Not found: ' + path }, 404, origin);
  }
};