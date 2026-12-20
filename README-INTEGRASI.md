# Warung OTP — konfigurasi integrasi & channel notification

## Status source
- `index.html` / `style.css`: UI dashboard, bukan aplikasi transaksi live.
- `integrations/telegram-notifier.js`: modul Telegram Channel notification yang dapat dipanggil backend pada event **deposit paid terverifikasi** dan **order sukses provider**.
- Modul ini belum terhubung ke SC yang belum diberikan/audit; jangan klaim notif live sampai event handler SC/backend memanggil fungsi ini.

## Credential server
1. Salin `.env.example` menjadi `.env` di root project backend.
2. Isi `ASCNOOTP_API_KEY` dengan API key AscnoOTP. Provider API base URL default diset `https://ascnotp.com` (verifikasi sesuai docs provider akun).
3. Isi `TELEGRAM_BOT_TOKEN` dari BotFather.
4. Isi `TELEGRAM_CHANNEL_ID` dengan ID channel (format biasanya `-100...`) atau channel username yang bot punya akses.
5. Isi `WEBSITE_URL` dengan URL website yang sudah deploy, dipakai untuk inline URL button notif.
6. Tambahkan bot ke channel dan jadikan admin dengan izin post messages.
7. Jangan commit `.env`, jangan kirim token/key ke frontend, screenshots, atau public repo.


## Menghubungkan notifikasi dari backend
Import module ini dari backend event handler. Panggil `notifyDepositSuccess()` **setelah** gateway memberi status paid yang tervalidasi dan ledger saldo sudah dikredit secara idempotent. Panggil `notifyOrderSuccess()` **setelah** provider order sukses. Jangan panggil dari tombol UI atau sebelum transaksi confirmed.

Contoh:
```js
const { notifyDepositSuccess, notifyOrderSuccess } = require('./integrations/telegram-notifier');
// payment status handler, after validation and exactly-once credit:
await notifyDepositSuccess({ username, userId, amount, method: 'QRIS', transactionId });
// order handler, after provider success:
await notifyOrderSuccess({ username, userId, country, service, price, phoneMasked, orderId });
```

## Deposit minimum
`MIN_DEPOSIT=2000` sebagai konfigurasi aplikasi. Payment gateway tetap dapat punya batas/biaya sendiri; validasi final harus di backend.

## Dokumentasi deploy checklist
- Backend runtime Node.js LTS
- MongoDB URI, JWT secret, provider key, payment gateway credential dan Telegram token berada di server environment
- Konfigurasi HTTPS dan domain website
- Payment callback/polling dengan verifikasi signature/provider status
- Atomic saldo/ledger, idempotency key, dedup notif
- Test transaksi sandbox/test mode sebelum transaksi nyata

## API provider AscnoOTP
Lihat file `docs/AscnoOTP_API_Reference.zip` pada paket backend NusaOTP sebelumnya atau dokumentasi resmi AscnoOTP. Validasi request, response, endpoint, serta aturan refund/cancel sebelum deploy. API key wajib di server.

## Modul akun (`account.js`)

Modul `account.js` menyediakan penyimpanan akun lokal di `database/accounts.json`:
- `createAccount({ username, name, email, password })` membuat akun dan menyimpan password sebagai bcrypt hash.
- `verifyLogin({ usernameOrEmail, password })` memverifikasi login; hasilnya profil publik tanpa hash atau `null`.
- `getAccountByUsername(username)` mengambil profil publik.
- `listAccounts()` mengembalikan daftar profil publik (tanpa password/hash).
- `deleteAccountByUsername(username)` menghapus akun.

Install dependency: `npm install bcryptjs`.

**Catatan:** Ini modul penyimpanan, belum otomatis terhubung ke form daftar/login di halaman web. Untuk deployment publik, gunakan backend/API, rate-limit login, validasi server-side, HTTPS, dan backup database. Jangan mengirim file `accounts.json` ke browser atau commit ke Git.


### Notifikasi member baru (chat pribadi owner)
Isi `TELEGRAM_BOT_TOKEN` dan `OWNER_TELEGRAM_ID` di `.env`. Saat pendaftaran akun tersimpan, bot mengirim nama, username, email, ID akun, dan waktu daftar ke chat pribadi owner. Password asli tidak dikirim/disimpan dalam pesan Telegram; database hanya menyimpan hash password. Owner harus pernah membuka chat bot dan menekan Start agar bot dapat mengirim pesan. Jika Telegram gagal, pendaftaran tetap berhasil dan error dicatat di log server.

## Kanal notifikasi order dan deposit

`TELEGRAM_CHANNEL_ID` dipakai khusus untuk notifikasi **order berhasil** dan **deposit berhasil**. Bot harus ditambahkan ke channel dan diberi izin mengirim pesan. Isi `.env`:

```env
TELEGRAM_BOT_TOKEN=TOKEN_BOT
TELEGRAM_CHANNEL_ID=@username_channel_atau_id_channel
OWNER_TELEGRAM_ID=ID_TELEGRAM_OWNER
WEBSITE_URL=https://domain-website-kamu
ENABLE_DEPOSIT_SUCCESS_NOTIFY=true
ENABLE_ORDER_SUCCESS_NOTIFY=true
```

- `notifyDepositSuccess(data)` mengirim notifikasi deposit ke channel.
- `notifyOrderSuccess(data)` mengirim notifikasi order sukses ke channel.
- `notifyNewMember(data)` mengirim notifikasi member baru ke chat pribadi owner (`OWNER_TELEGRAM_ID`), bukan channel.
- Ketiga pesan menyertakan tombol tautan buka website.

**Catatan:** fungsi notifier ini sudah tersedia, tetapi perlu dipanggil dari event backend yang benar-benar memverifikasi deposit/order berhasil. Modul ini sendiri belum menyambungkan event pembayaran atau order ke backend website.
