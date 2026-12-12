# Gadget Store — considered tech essentials

Gadget Store is a multi-page electronics storefront built with React, Vite, Express, and SQLite. The interface uses an obsidian, silver, and crimson palette and a marketplace-style layout.

## Features

- Search, browse categories, and view product details for 98 products across Computing, Audio, Desk setup, and Accessories
- Paginated product listings to keep browsing manageable
- Guest and signed-in shopping carts, coupons, and order history
- Email/password accounts with bcrypt password hashing and persistent HTTP-only sessions
- Optional Google sign-in using OAuth 2.0
- Razorpay Standard Checkout integration with server-side order creation, signature verification, and payment webhooks
- Responsive storefront, account, cart, and checkout pages

## Run locally

Requirements: Node.js 22.9 or newer.

```sh
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to the Express API on port `3001`. The SQLite database is created at `server/data/store.sqlite` the first time the API starts.

Provider credentials are optional for browsing and account creation. Copy `.env.example` to `.env` if you want to configure Google or Razorpay. In PowerShell:

```powershell
Copy-Item .env.example .env
```

The local server reads `.env` on startup. Restart `npm run dev` after changing environment variables. Set `DATABASE_PATH` or `PORT` in `.env` to override the default database location or API port.

## Google sign-in

1. Create an OAuth 2.0 **Web application** client in Google Cloud Console.
2. Add `http://localhost:3001/api/auth/google/callback` as an authorized redirect URI.
3. Set these values in `.env`:

   ```env
   GOOGLE_CLIENT_ID=your-client-id
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_CALLBACK_URL=http://localhost:3001/api/auth/google/callback
   APP_URL=http://localhost:5173
   ```

For deployment, set `GOOGLE_CALLBACK_URL` to the public HTTPS callback URL and `APP_URL` to the deployed storefront URL.

## Razorpay payments

Use **test-mode** credentials while developing. Add these values to `.env`:

```env
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
```

The key ID and secret enable online checkout. To receive payment status updates, configure a Razorpay webhook for `payment.captured` and `payment.failed`, using `/api/payments/razorpay/webhook` as the endpoint and the same webhook secret. A locally running webhook endpoint needs a secure public tunnel for Razorpay to reach it.

Payment secrets stay on the server. Do not put them in frontend code or commit them. For production, use HTTPS and a deployment secret manager; live charges require deliberately configured live-mode credentials.

## Production

```sh
npm run build
npm start
```

The Express server serves the built storefront and API together. In production, set `NODE_ENV=production`, a unique `SESSION_SECRET` of at least 32 characters, `APP_URL`, and your provider credentials.

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/products` | Product catalog |
| `GET` | `/api/cart` | Current guest or customer cart |
| `POST` | `/api/cart` | Add a product with `{ "productId": 4, "qty": 1 }` |
| `PUT` | `/api/cart/:productId` | Set quantity with `{ "qty": 2 }` |
| `DELETE` | `/api/cart/:productId` | Remove a cart item |
| `POST` | `/api/auth/register` | Create an email/password account |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/auth/google` | Begin Google sign-in |
| `POST` | `/api/coupons/apply` | Validate a coupon with `{ "code": "TECH10" }` |
| `POST` | `/api/payments/razorpay/order` | Create a payment order |
| `POST` | `/api/payments/razorpay/verify` | Verify a completed payment |
| `POST` | `/api/payments/razorpay/webhook` | Receive signed Razorpay events |
| `GET` | `/api/orders` | List the signed-in customer’s orders |
| `GET` | `/api/orders/:id` | View an owned order |

Available demo coupons: `TECH10` (10% off) and `SAVE5000` (₹5,000 off). Customer order details are restricted to the owning account.

## Tests

```sh
npm test
```
