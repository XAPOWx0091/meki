# WARUNG OTP V22 — Integrasi saldo bersama + Fayupedia

## Perubahan
- Deposit tetap melalui QRIS MeldaPay.
- Order Nokos dan Suntik Sosmed menggunakan saldo akun yang sama (`balance:<userId>`).
- Halaman Suntik Sosmed mengambil daftar layanan dari Fayupedia.
- Order Sosmed diteruskan ke Fayupedia setelah saldo dipotong.
- Status order, permintaan refill, dan status refill memiliki endpoint backend.
- Jika provider memberi respons gagal yang jelas, saldo dikembalikan. Jika koneksi/format respons ambigu, order ditandai `provider_unknown` dan saldo ditahan agar tidak terjadi order ganda; owner perlu rekonsiliasi.

## Cloudflare Worker Variables / Secrets
Tambahkan sebagai **Secrets**:
- `FAYU_ID` — ID API Fayupedia
- `FAYU_APIKEY` — API key Fayupedia

Tambahkan sebagai **Variables**:
- `FAYU_BASE_URL` = `https://fayupedia.id` (opsional)
- `SMM_MARKUP_PERCENT` = `20` (contoh markup 20%; sesuaikan)

Jangan masukkan ID/API key ke HTML, app.js, GitHub publik, atau kirim ke chat.

## Catatan penting kompatibilitas API
ZIP V21 hanya berisi endpoint Fayupedia yang diberikan, bukan spesifikasi request/response lengkap. Adapter V22 saat ini mengirim POST `application/x-www-form-urlencoded` ke enam path dan menyertakan `api_id`, `api_key` (serta alias `id`, `key`) pada body. Field order yang dipakai: `service`, `target`, `link`, `quantity`; status memakai `order`; refill memakai `order`; daftar layanan dinormalisasi dari field umum `service/id`, `name`, `category/type`, `rate/price`, `min`, `max`.

**Integrasi belum dapat dinyatakan live-terverifikasi** sampai diuji dengan akun Fayupedia milik owner. Jika dokumentasi resmi menggunakan nama field atau metode berbeda, sesuaikan fungsi `fayuRequest()` dan normalisasi `fayuServices()` di `worker.js`. Jangan lakukan order produksi sebelum tes daftar layanan, saldo provider, order kecil, status, dan refill berhasil.

## API internal Suntik Sosmed
- `GET /api/owner/fayu-balance` (khusus owner, untuk cek saldo provider)
- `GET /api/smm/services`
- `POST /api/smm/order` body `{ "itemId": "ID_LAYANAN", "target": "URL_TARGET", "quantity": 100 }`
- `GET /api/smm/orders`
- `GET /api/smm/check?id=ID_ORDER_WARUNGOTP`
- `POST /api/smm/refill/ID_ORDER_WARUNGOTP`
- `GET /api/smm/refill-status/ID_ORDER_WARUNGOTP`

## Deploy
Upload isi folder `NEW` ke project Cloudflare Pages/Worker sesuai setup V21. Pertahankan binding `USERS`, `DB`, `ASSETS`, `JWT_SECRET`, ASCNOTP dan MeldaPay yang sudah ada. Jangan mengganti ID KV/D1 yang sedang dipakai.

## Notifikasi Telegram Suntik Sosmed (tambahan V22)
Tambahkan sebagai **Variables** (default aktif jika tidak diisi; isi `false` untuk menonaktifkan):
- `ENABLE_SMM_PROCESS_NOTIFY` = `true` — kirim saat Fayupedia menerima order dan mengembalikan ID pesanan.
- `ENABLE_SMM_SUCCESS_NOTIFY` = `true` — kirim saat pengecekan status pertama kali mendeteksi `success`, `completed`, `done`, atau `finished`.

Kedua notifikasi dikirim ke `TELEGRAM_CHANNEL_ID` dan `OWNER_TELEGRAM_ID`, memakai tombol website yang sama dari `WEBSITE_URL`. Tidak ada notifikasi order gagal. Notifikasi berhasil dipicu saat endpoint pengecekan status dipanggil; pastikan frontend melakukan polling/cek status agar perubahan selesai terdeteksi.
