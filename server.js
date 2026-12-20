
'use strict';
require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { createAccount, verifyLogin, getAccountByUsername } = require('./account');

const app = express();
const PORT = Number(process.env.PORT || 3071);
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('ERROR: JWT_SECRET wajib diisi minimal 32 karakter di environment.');
  process.exit(1);
}

app.disable('x-powered-by');

const ALLOWED = [
  'https://market-otp.my.id',
  'https://market-otp.anakjbstore54.worker.dev',
  'http://localhost:3000'
];

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
  }
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Credentials', 'true');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

app.use(express.json({ limit: '20kb' }));

const buckets = new Map();
function limitAuth(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  let b = buckets.get(key) || { count: 0, start: now };
  if (now - b.start > 10 * 60 * 1000) b = { count: 0, start: now };
  b.count++;
  buckets.set(key, b);
  if (b.count > 25) return res.status(429).json({ message: 'Terlalu banyak percobaan. Coba lagi 10 menit.' });
  next();
}

function b64(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

function makeToken(user) {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ sub: user.id, username: user.username, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 7 * 86400 });
  const input = head + '.' + body;
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(input).digest('base64url');
  return input + '.' + sig;
}

function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('invalid');
    const input = parts[0] + '.' + parts[1];
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(input).digest('base64url');
    if (!crypto.timingSafeEqual(Buffer.from(parts[2]), Buffer.from(expected))) throw new Error('invalid');
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) throw new Error('expired');
    const user = getAccountByUsername(payload.username);
    if (!user || user.id !== payload.sub) throw new Error('notfound');
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ message: 'Sesi tidak valid. Silakan login ulang.' });
  }
}

const PRODUCTS = [
  { id: 'wa-1', name: 'OTP WhatsApp', price: 2000, desc: 'OTP WA 1x, fast respon' },
  { id: 'wa-5', name: 'OTP WhatsApp x5', price: 9000, desc: 'Paket hemat 5x OTP WA' },
  { id: 'tg-1', name: 'OTP Telegram', price: 2000, desc: 'OTP Telegram 1x' },
  { id: 'ig-1', name: 'OTP Instagram', price: 3000, desc: 'OTP IG 1x' },
  { id: 'google-1', name: 'OTP Google / Gmail', price: 3000, desc: 'OTP Google 1x' },
  { id: 'fb-1', name: 'OTP Facebook', price: 3000, desc: 'OTP FB 1x' }
];

app.post('/api/register', limitAuth, async (req, res) => {
  try {
    const user = await createAccount({ name: req.body.name, username: req.body.username, email: req.body.email, password: req.body.password });
    return res.status(201).json({ message: 'Registrasi berhasil', user, token: makeToken(user) });
  } catch (e) {
    return res.status(400).json({ message: e.message || 'Registrasi gagal' });
  }
});

app.post('/api/login', limitAuth, async (req, res) => {
  try {
    const user = await verifyLogin({ usernameOrEmail: req.body.usernameOrEmail, password: req.body.password });
    if (!user) return res.status(401).json({ message: 'Username/email atau password salah.' });
    return res.json({ message: 'Login berhasil', user, token: makeToken(user) });
  } catch (e) {
    return res.status(400).json({ message: 'Login gagal.' });
  }
});

app.get('/api/me', auth, (req, res) => res.json({ user: req.user }));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/products', (req, res) => res.json({ products: PRODUCTS }));

app.post('/api/order', auth, (req, res) => {
  const product = PRODUCTS.find(p => p.id === req.body.productId);
  if (!product) return res.status(400).json({ message: 'Produk tidak ditemukan.' });
  if (!req.body.nomor) return res.status(400).json({ message: 'Nomor tujuan wajib diisi.' });
  const order = { id: 'ORD-' + Date.now().toString().slice(-8), user: req.user.username, product: product.name, price: product.price, nomor: req.body.nomor, status: 'pending', createdAt: new Date().toISOString() };
  return res.status(201).json({ message: 'Order berhasil dibuat.', order });
});

app.use((req, res, next) => {
  if (/^\/(?:database|\.env|account\.js|server\.js|package\.json)(?:\/|$)/i.test(req.path)) return res.status(404).end();
  next();
});

app.use(express.static(__dirname, { index: 'index.html', dotfiles: 'deny' }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.listen(PORT, '0.0.0.0', () => console.log('Warung OTP server listening on ' + PORT));