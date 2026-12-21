# Warung OTP — auth starter (Node.js)

This ZIP contains a Node.js backend for the existing dashboard UI and real register/login flows. It is **not** a live OTP order/deposit integration yet.

## Run on a Node.js host panel
1. Upload and extract the ZIP so `package.json`, `server.js`, `account.js`, and `index.html` are in the same project root (`maulana-nokos/`).
2. Set the startup command to `npm start` (the package now includes a `start` script).
3. Set the environment variables in the hosting panel:
   - `JWT_SECRET`: a random secret at least 32 characters long.
   - `TELEGRAM_BOT_TOKEN`, `OWNER_TELEGRAM_ID`, `WEBSITE_URL`: optional for owner-only new-member notifications; bot must be started by owner in private chat.
   - `TELEGRAM_CHANNEL_ID`: optional for later deposit/order channel notifications.
4. Start/restart the app. Use the host's assigned port (`PORT` is read automatically).


## Environment variables
See `.env.example`. Do not expose `.env` in public files or commit it to GitHub.


## Account flow
- `POST /api/register` accepts `{name, username, email, password}`.
- `POST /api/login` accepts `{usernameOrEmail, password}`.
- `GET /api/me` requires `Authorization: Bearer <token>`.
- Passwords are stored as bcrypt hashes in `database/accounts.json`.
- The owner member-registration Telegram alert includes name, username, email, account ID and date, but never the plaintext password.


## Status/limitations
- The account system and UI register/login are wired to this server.
- Account data currently uses a local JSON file; persist the project directory or move storage to MongoDB before production-scale use.
- Order provider API, deposit payment gateway, account wallet, and successful order/deposit notifications are still not wired to real transactions.
- Serve the app from this Node server, not Netlify Drop/static-only hosting, if you want register/login to work.
