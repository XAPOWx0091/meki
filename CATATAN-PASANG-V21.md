# V21 - ringkas
Variables baru di Cloudflare (Settings > Variables and Secrets):
- MELDAPAY_API_KEY        (Secret)  API Key dari menu Pengaturan MeldaPay
- MELDAPAY_WEBHOOK_SECRET (Secret)  Webhook Secret dari menu Pengaturan MeldaPay
Di dashboard MeldaPay > Pengaturan, isi Callback URL: https://warungotp.biz.id/api/meldapay/webhook
Biaya admin: atur "penanggung fee" di MeldaPay (pembeli = total lebih besar dari nominal).
Deposit nokos & Suntik Sosmed sekarang SAMA-SAMA pakai QRIS MeldaPay. ASCNOTP_API_KEY tetap dipakai untuk beli nomor.
wrangler.toml: ada Cron Trigger tiap 2 menit (refund pesanan kedaluwarsa otomatis). Pastikan ikut ter-deploy.
Suntik Sosmed: pembayaran sudah otomatis; pemesanan ke Fayupedia BELUM tersambung (owner dapat notif Telegram "DIBAYAR" untuk diproses manual).
Link grup WhatsApp & Maintenance Suntik: diisi di Owner Panel > Pengaturan.
