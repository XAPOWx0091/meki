'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const DB_FILE = path.join(__dirname, 'account.json');

function loadDB() {
  try {
    if (!fs.existsSync(DB_FILE)) return [];
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) { return []; }
}

function saveDB(users) {
  fs.writeFileSync(DB_FILE, JSON.stringify(users, null, 2));
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password + 'market-otp-salt').digest('hex');
}

function safeUser(user) {
  return { id: user.id, name: user.name, username: user.username, email: user.email };
}

async function createAccount({ name, username, email, password }) {
  username = (username || '').trim().toLowerCase();
  email = (email || '').trim().toLowerCase();
  if (!username || !password) throw new Error('Username dan password wajib diisi.');
  if (password.length < 6) throw new Error('Password minimal 6 karakter.');
  const users = loadDB();
  if (users.find(u => u.username === username)) throw new Error('Username sudah dipakai.');
  if (email && users.find(u => u.email === email)) throw new Error('Email sudah dipakai.');
  const user = { id: crypto.randomUUID(), name: name || username, username, email, pass: hashPassword(password), createdAt: new Date().toISOString() };
  users.push(user);
  saveDB(users);
  return safeUser(user);
}

async function verifyLogin({ usernameOrEmail, password }) {
  const key = (usernameOrEmail || '').trim().toLowerCase();
  const users = loadDB();
  const user = users.find(u => u.username === key || u.email === key);
  if (!user) return null;
  if (user.pass !== hashPassword(password)) return null;
  return safeUser(user);
}

function getAccountByUsername(username) {
  const users = loadDB();
  const user = users.find(u => u.username === (username || '').toLowerCase());
  return user ? safeUser(user) : null;
}

module.exports = { createAccount, verifyLogin, getAccountByUsername };