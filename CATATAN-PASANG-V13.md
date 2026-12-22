# Warung OTP v13 - tema POP (kuning), dibuat di atas project kamu (ada Reseller API)

Upload SEMUA isi folder ini ke repo (timpa file lama). Jumlah file hanya 44, aman untuk upload web GitHub.

Yang baru / berubah:
- index.html, app.js, pop.css (satu file CSS pengganti style*.css), pop-dev.css
- developer.html, api-test.html  -> tampilan POP, isi & fungsi API tidak diubah
- worker.js  -> hanya DITAMBAH 3 setting warna (themeMain, themeBtn, themeNav). Reseller API & lainnya utuh.
- owner.html -> hanya DITAMBAH kartu "Tema warna website".
- wrangler.toml -> isi database_id D1 dengan ID aslimu (dashboard Cloudflare > D1 > warungotp).

File lama yang dihapus karena tidak dipakai lagi: style.css, style-new.css, style-premium.css, style-v6.css, style-lb.css

Catatan tampilan (sengaja mengikuti gambar):
- Teks berjalan INFO di atas tidak ditampilkan (gambar tidak memilikinya). Isi pengumuman admin tetap muncul sebagai kartu di Notifikasi.
- Header (logo + HALO, nama + lonceng) hanya di halaman Home. Menu bawah: Home, Pesanan, Order, Deposit, Profil.
- Leaderboard & Developer dibuka dari Profil / tombol API KEY di Home.
- Mode gelap dihapus.
- Order: pilih negara -> bar hitam "TOTAL + BELI SEKARANG" muncul di bawah (menu bawah tersembunyi selama bar tampil; tap negara yang sama lagi untuk batal pilih).
- Deposit: biaya admin tampil "Otomatis" sampai deposit pertama dibuat, setelahnya muncul perkiraan (≈) berdasarkan biaya terakhir.
