import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { additionalProducts } from "./catalog.js";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import express from "express";
import { rateLimit } from "express-rate-limit";

const serverDirectory = dirname(fileURLToPath(import.meta.url));
const databasePath = process.env.DATABASE_PATH || join(serverDirectory, "data", "store.sqlite");
const appUrl = process.env.APP_URL || "http://localhost:5173";
const port = Number(process.env.PORT || 3001);
const isProduction = process.env.NODE_ENV === "production";
if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error("SESSION_SECRET must contain at least 32 characters in production.");
}

mkdirSync(dirname(databasePath), { recursive: true });

const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    image TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0),
    tag TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS coupons (
    code TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('percent', 'flat')),
    value INTEGER NOT NULL CHECK (value > 0),
    label TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT,
    google_sub TEXT UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS oauth_states (
    state_hash TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cart_lines (
    owner_key TEXT NOT NULL,
    product_id INTEGER NOT NULL REFERENCES products(id),
    qty INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 99),
    PRIMARY KEY (owner_key, product_id)
  );
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    subtotal INTEGER NOT NULL,
    discount INTEGER NOT NULL,
    total INTEGER NOT NULL,
    coupon_code TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL REFERENCES orders(id),
    product_id INTEGER REFERENCES products(id),
    product_name TEXT NOT NULL,
    unit_price INTEGER NOT NULL,
    qty INTEGER NOT NULL
  );
`);

function ensureColumn(table, column, declaration) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${declaration}`);
  }
}

ensureColumn("orders", "user_id", "INTEGER REFERENCES users(id)");
ensureColumn("orders", "payment_status", "TEXT NOT NULL DEFAULT 'demo_unpaid'");
ensureColumn("orders", "razorpay_order_id", "TEXT");
ensureColumn("orders", "razorpay_payment_id", "TEXT");
ensureColumn("orders", "shipping_address", "TEXT");
ensureColumn("order_items", "product_id", "INTEGER REFERENCES products(id)");
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS orders_razorpay_order_id ON orders(razorpay_order_id)");

const products = [
  { id: 1, name: "Dell Inspiron 3525", category: "Computing", description: "A practical everyday laptop. Specifications: 15.6-inch Full HD display, AMD Ryzen 5 5625U, 8GB DDR4 memory, 512GB NVMe SSD, integrated Radeon graphics, Wi-Fi 6.", image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80", price: 47990, tag: "Everyday icon" },
  { id: 2, name: "Dell XPS 13", category: "Computing", description: "A compact premium laptop for work on the move. Specifications: 13.4-inch FHD+ display, Intel Core Ultra 5, 16GB LPDDR5X memory, 512GB SSD, Wi-Fi 6E, Thunderbolt 4 ports.", image: "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=900&q=80", price: 103499, tag: "Bestseller" },
  { id: 3, name: "HP Victus 15", category: "Computing", description: "A gaming-ready laptop for work and play. Specifications: 15.6-inch Full HD 144Hz display, AMD Ryzen 7 7840HS, NVIDIA GeForce RTX 4050 6GB, 16GB DDR5 memory, 512GB SSD.", image: "https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=900&q=80", price: 99490, tag: "Power player" },
  { id: 4, name: "Studio Headphones", category: "Audio", description: "Closed-back headphones for focused listening. Specifications: 40mm dynamic drivers, 20Hz–20kHz frequency response, Bluetooth 5.3, 3.5mm wired input, USB-C charging.", image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80", price: 12990, tag: "New arrival" },
  { id: 5, name: "Mechanical Keyboard", category: "Desk setup", description: "A versatile mechanical keyboard for a responsive typing feel. Specifications: 75% compact layout, hot-swappable switches, RGB backlighting, Bluetooth and USB-C wired modes, rechargeable battery.", image: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80", price: 8490, tag: "Staff pick" },
  { id: 6, name: "Studio Monitor 27", category: "Desk setup", description: "A spacious display for everyday work. Specifications: 27-inch QHD IPS panel, 75Hz refresh rate, 99% sRGB coverage, HDMI and DisplayPort inputs, height-adjustable stand.", image: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80", price: 28990, tag: "Desk essential" },
  { id: 7, name: "MacBook Air 13", category: "Computing", description: "A light laptop for work and travel. Specifications: 13.6-inch Liquid Retina display, Apple M3 8-core CPU and 10-core GPU, 16GB unified memory, 256GB SSD, Wi-Fi 6E, MagSafe charging.", image: "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=80", price: 114900, tag: "Lightweight pick" },
  { id: 8, name: "ASUS Zenbook 14 OLED", category: "Computing", description: "A portable laptop with a vivid OLED screen. Specifications: 14-inch 2.8K OLED 120Hz display, Intel Core Ultra 7, 16GB LPDDR5X memory, 1TB SSD, Wi-Fi 6E, Thunderbolt 4.", image: "https://images.unsplash.com/photo-1593642532744-d377ab507dc8?auto=format&fit=crop&w=900&q=80", price: 87990, tag: "OLED display" },
  { id: 9, name: "Lenovo Yoga Slim 7", category: "Computing", description: "A flexible laptop for mobile work. Specifications: 14-inch 2.8K OLED display, AMD Ryzen 7 8840HS, 16GB LPDDR5X memory, 1TB NVMe SSD, Wi-Fi 6E, USB-C connectivity.", image: "https://images.unsplash.com/photo-1593642634367-d91a135587b5?auto=format&fit=crop&w=900&q=80", price: 89990, tag: "Work anywhere" },
  { id: 10, name: "Sony WH-1000XM5", category: "Audio", description: "Wireless headphones for focused listening. Specifications: 30mm drivers, Bluetooth 5.2 with LDAC, adaptive active noise cancellation, multipoint pairing, up to 30-hour battery life, USB-C charging.", image: "https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=900&q=80", price: 29990, tag: "Noise cancelling" },
  { id: 11, name: "JBL Live 770NC", category: "Audio", description: "Everyday wireless headphones with adaptable listening modes. Specifications: 40mm drivers, Bluetooth 5.3, adaptive noise cancelling, multipoint connection, up to 65-hour playback, USB-C charging.", image: "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80", price: 9999, tag: "Customer favourite" },
  { id: 12, name: "Sennheiser Momentum 4", category: "Audio", description: "Wireless headphones tuned for detailed listening. Specifications: 42mm transducers, Bluetooth 5.2 with aptX Adaptive, adaptive noise cancellation, 3.5mm and USB-C audio, up to 60-hour battery life.", image: "https://images.unsplash.com/photo-1487215078519-e21cc028cb29?auto=format&fit=crop&w=900&q=80", price: 27990, tag: "Studio sound" },
  { id: 13, name: "Logitech MX Master 3S", category: "Desk setup", description: "A precision mouse designed for long work sessions. Specifications: 8,000 DPI Darkfield sensor, MagSpeed electromagnetic scroll wheel, 7 programmable buttons, Bluetooth and Logi Bolt support, USB-C charging.", image: "https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=900&q=80", price: 9995, tag: "Work essential" },
  { id: 14, name: "Keychron K2 Pro", category: "Desk setup", description: "A compact mechanical keyboard with extensive customisation. Specifications: 75% 84-key layout, hot-swappable switches, QMK/VIA support, Bluetooth 5.1 and USB-C wired modes, 4,000mAh battery.", image: "https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=900&q=80", price: 11999, tag: "Mechanical" },
  { id: 15, name: "Dell UltraSharp 27", category: "Desk setup", description: "A high-resolution monitor for detailed work. Specifications: 27-inch 4K IPS panel, 60Hz refresh rate, 99% sRGB coverage, USB-C hub with up to 90W charging, HDMI and DisplayPort.", image: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80", price: 52990, tag: "4K clarity" },
  { id: 16, name: "Samsung T7 Shield 1TB", category: "Accessories", description: "Portable storage built for travel. Specifications: 1TB SSD, USB 3.2 Gen 2, up to 1,050MB/s read and 1,000MB/s write, IP65 dust/water resistance, 3m drop protection.", image: "https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=900&q=80", price: 11999, tag: "Rugged storage" },
  { id: 17, name: "Anker Nano 65W", category: "Accessories", description: "A compact charger for compatible mobile devices and laptops. Specifications: 65W USB-C Power Delivery, GaN design, foldable plug, 100–240V input, over-temperature and over-current protection.", image: "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=900&q=80", price: 3999, tag: "Travel friendly" },
  { id: 18, name: "Logitech Pebble 2 Combo", category: "Accessories", description: "A quiet keyboard-and-mouse set for portable work. Specifications: compact wireless keyboard, silent low-profile keys, silent optical mouse, Bluetooth multi-device pairing, 2 AAA batteries per device.", image: "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=900&q=80", price: 5995, tag: "Desk duo" },
  ...additionalProducts,
];

const seed = db.transaction(() => {
  const insertProduct = db.prepare(`
    INSERT INTO products (id, name, category, description, image, price, tag)
    VALUES (@id, @name, @category, @description, @image, @price, @tag)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name, category = excluded.category, description = excluded.description,
      image = excluded.image, price = excluded.price, tag = excluded.tag
  `);
  products.forEach((product) => insertProduct.run(product));
  db.prepare(`
    INSERT INTO coupons (code, type, value, label) VALUES
      ('TECH10', 'percent', 10, '10% off'),
      ('SAVE5000', 'flat', 5000, '₹5,000 off')
    ON CONFLICT(code) DO UPDATE SET type = excluded.type, value = excluded.value, label = excluded.label
  `).run();
  const legacyCartExists = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'cart_items'").get();
  if (legacyCartExists) {
    db.prepare(`
      INSERT OR IGNORE INTO cart_lines (owner_key, product_id, qty)
      SELECT 'guest:legacy', product_id, qty FROM cart_items
    `).run();
  }
  const initialized = db.prepare("SELECT value FROM settings WHERE key = 'cart_seeded'").get();
  if (!initialized && legacyCartExists) {
    db.prepare("INSERT OR IGNORE INTO cart_items (product_id, qty) VALUES (1, 1), (2, 1), (3, 1)").run();
    db.prepare("INSERT INTO settings (key, value) VALUES ('cart_seeded', 'true')").run();
  }
});
seed();

const app = express();
const cookieName = "forme_session";
const sessionLifetime = 30 * 24 * 60 * 60 * 1000;
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Try again in 15 minutes." },
});

function parseCookies(header = "") {
  return Object.fromEntries(header.split(";").map((part) => {
    const separator = part.indexOf("=");
    if (separator < 0) return ["", ""];
    return [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
  }).filter(([key]) => key));
}

function hash(value) {
  return createHmac("sha256", process.env.SESSION_SECRET || "forme-local-development-session-secret").update(value).digest("hex");
}

function ownerKey(request) {
  return request.user ? `user:${request.user.id}` : `guest:${request.sessionHash}`;
}

function setSessionCookie(response, token) {
  response.cookie(cookieName, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: sessionLifetime,
  });
}

function createSession(userId) {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hash(token);
  db.prepare("INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(tokenHash, userId, Date.now() + sessionLifetime);
  return { token, tokenHash };
}

function mergeCart(sourceKey, destinationKey) {
  const merge = db.transaction(() => {
    const lines = db.prepare("SELECT product_id, qty FROM cart_lines WHERE owner_key = ?").all(sourceKey);
    for (const line of lines) {
      db.prepare(`
        INSERT INTO cart_lines (owner_key, product_id, qty) VALUES (?, ?, ?)
        ON CONFLICT(owner_key, product_id) DO UPDATE SET qty = MIN(99, cart_lines.qty + excluded.qty)
      `).run(destinationKey, line.product_id, line.qty);
    }
    db.prepare("DELETE FROM cart_lines WHERE owner_key = ?").run(sourceKey);
  });
  merge();
}

function authenticateUser(request, response, next) {
  const cookies = parseCookies(request.headers.cookie);
  let token = cookies[cookieName];
  let tokenHash = token && /^[a-f0-9]{64}$/i.test(token) ? hash(token) : null;
  let session = tokenHash
    ? db.prepare(`
        SELECT auth_sessions.token_hash, auth_sessions.user_id, users.name, users.email
        FROM auth_sessions LEFT JOIN users ON users.id = auth_sessions.user_id
        WHERE auth_sessions.token_hash = ? AND auth_sessions.expires_at > ?
      `).get(tokenHash, Date.now())
    : null;

  if (!session) {
    if (tokenHash) db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").run(tokenHash);
    const created = createSession(null);
    token = created.token;
    tokenHash = created.tokenHash;
    session = { token_hash: tokenHash, user_id: null, name: null, email: null };
    setSessionCookie(response, token);
    const unclaimedLegacy = db.prepare("SELECT value FROM settings WHERE key = 'legacy_cart_claimed'").get();
    if (!unclaimedLegacy) {
      mergeCart("guest:legacy", `guest:${tokenHash}`);
      db.prepare("INSERT INTO settings (key, value) VALUES ('legacy_cart_claimed', 'true')").run();
    }
  }

  request.sessionHash = tokenHash;
  request.authSession = session;
  request.user = session.user_id
    ? { id: session.user_id, name: session.name, email: session.email }
    : null;
  next();
}

app.set("trust proxy", isProduction ? 1 : false);
app.use(express.json({
  limit: "20kb",
  verify: (request, _response, buffer) => {
    request.rawBody = Buffer.from(buffer);
  },
}));
app.use(authenticateUser);

function requireUser(request, response, next) {
  if (!request.user) return response.status(401).json({ error: "Sign in to continue." });
  return next();
}

function rotateSession(request, response, user) {
  const guestOwner = `guest:${request.sessionHash}`;
  const userOwner = `user:${user.id}`;
  mergeCart(guestOwner, userOwner);
  db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").run(request.sessionHash);
  const session = createSession(user.id);
  setSessionCookie(response, session.token);
}

function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function getCart(request) {
  return db.prepare(`
    SELECT p.id, p.name, p.category, p.image, p.price, p.description, p.tag, ci.qty
    FROM cart_lines ci JOIN products p ON p.id = ci.product_id
    WHERE ci.owner_key = ? ORDER BY p.id
  `).all(ownerKey(request));
}

function getCartResponse(request) {
  const items = getCart(request);
  return {
    items,
    count: items.reduce((sum, item) => sum + item.qty, 0),
    subtotal: items.reduce((sum, item) => sum + item.price * item.qty, 0),
  };
}

const findCoupon = db.prepare("SELECT code, type, value, label FROM coupons WHERE code = ?");
const getDiscount = (subtotal, coupon) => coupon.type === "percent"
  ? Math.round((subtotal * coupon.value) / 100)
  : Math.min(subtotal, coupon.value);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

app.get("/api/health", (_request, response) => response.json({ status: "ok" }));
app.get("/api/auth/config", (_request, response) => response.json({
  googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || null,
}));
app.get("/api/auth/me", (request, response) => response.json({
  user: request.user,
  googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
}));
app.post("/api/auth/register", authRateLimit, async (request, response, next) => {
  try {
    const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    if (name.length < 2 || name.length > 80) throw new HttpError(400, "Enter a name between 2 and 80 characters.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new HttpError(400, "Enter a valid email address.");
    if (Buffer.byteLength(password, "utf8") < 8 || Buffer.byteLength(password, "utf8") > 72) {
      throw new HttpError(400, "Password must be between 8 and 72 bytes.");
    }
    if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
      throw new HttpError(409, "An account with this email already exists.");
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = db.prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
      .run(name, email, passwordHash);
    const user = { id: Number(result.lastInsertRowid), name, email };
    rotateSession(request, response, user);
    response.status(201).json({ user: safeUser(user) });
  } catch (error) {
    next(error);
  }
});
app.post("/api/auth/login", authRateLimit, async (request, response, next) => {
  try {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    const user = db.prepare("SELECT id, name, email, password_hash FROM users WHERE email = ?").get(email);
    if (Buffer.byteLength(password, "utf8") > 72 || !user?.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
      throw new HttpError(401, "Email or password is incorrect.");
    }
    rotateSession(request, response, user);
    response.json({ user: safeUser(user) });
  } catch (error) {
    next(error);
  }
});
app.post("/api/auth/logout", (request, response) => {
  const guestSession = createSession(null);
  if (request.user) mergeCart(`user:${request.user.id}`, `guest:${guestSession.tokenHash}`);
  db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").run(request.sessionHash);
  setSessionCookie(response, guestSession.token);
  response.status(204).end();
});

app.get("/api/auth/google", (request, response) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return response.status(503).json({ error: "Google sign-in is not configured yet." });
  }
  const state = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO oauth_states (state_hash, expires_at) VALUES (?, ?)").run(hash(state), Date.now() + 10 * 60 * 1000);
  response.cookie("forme_google_state", state, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/api/auth/google/callback",
    maxAge: 10 * 60 * 1000,
  });
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL || `http://localhost:${port}/api/auth/google/callback`;
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: callbackUrl,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  }).toString();
  return response.redirect(authorize.toString());
});
app.get("/api/auth/google/callback", async (request, response) => {
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL || `http://localhost:${port}/api/auth/google/callback`;
  const stateCookie = parseCookies(request.headers.cookie).forme_google_state;
  const stateEntry = typeof request.query.state === "string"
    ? db.prepare("SELECT state_hash FROM oauth_states WHERE state_hash = ? AND expires_at > ?").get(hash(request.query.state), Date.now())
    : null;
  if (!stateCookie || stateCookie !== request.query.state || !stateEntry) {
    return response.redirect(`${appUrl}/login?error=google_state`);
  }
  db.prepare("DELETE FROM oauth_states WHERE state_hash = ?").run(stateEntry.state_hash);
  response.clearCookie("forme_google_state", { path: "/api/auth/google/callback" });
  if (typeof request.query.code !== "string") return response.redirect(`${appUrl}/login?error=google_cancelled`);
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: request.query.code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: callbackUrl,
        grant_type: "authorization_code",
      }),
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Google token exchange failed.");
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileResponse.json();
    if (!profileResponse.ok || !profile.sub || !profile.email || profile.email_verified !== true) {
      throw new Error("Google did not return a verified email.");
    }
    const normalizedEmail = profile.email.toLowerCase();
    const existing = db.prepare("SELECT id, name, email, google_sub FROM users WHERE google_sub = ? OR email = ?")
      .get(profile.sub, normalizedEmail);
    let user;
    if (existing) {
      db.prepare("UPDATE users SET google_sub = COALESCE(google_sub, ?) WHERE id = ?").run(profile.sub, existing.id);
      user = existing;
    } else {
      const result = db.prepare("INSERT INTO users (name, email, google_sub) VALUES (?, ?, ?)")
        .run(String(profile.name || normalizedEmail).slice(0, 80), normalizedEmail, profile.sub);
      user = { id: Number(result.lastInsertRowid), name: String(profile.name || normalizedEmail).slice(0, 80), email: normalizedEmail };
    }
    rotateSession(request, response, user);
    return response.redirect(`${appUrl}/account`);
  } catch (error) {
    console.error("Google OAuth failed:", error.message);
    return response.redirect(`${appUrl}/login?error=google_failed`);
  }
});

app.get("/api/products", (_request, response) => {
  response.json(db.prepare("SELECT * FROM products ORDER BY id").all());
});
app.get("/api/cart", (request, response) => response.json(getCartResponse(request)));

app.post("/api/cart", (request, response, next) => {
  try {
    const { productId, qty = 1 } = request.body ?? {};
    if (!Number.isInteger(productId) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new HttpError(400, "Choose a product and a quantity from 1 to 99.");
    }
    if (!db.prepare("SELECT id FROM products WHERE id = ?").get(productId)) {
      throw new HttpError(404, "That product is no longer available.");
    }
    const current = db.prepare("SELECT qty FROM cart_lines WHERE owner_key = ? AND product_id = ?")
      .get(ownerKey(request), productId);
    if ((current?.qty ?? 0) + qty > 99) throw new HttpError(400, "The maximum quantity per item is 99.");
    db.prepare(`
      INSERT INTO cart_lines (owner_key, product_id, qty) VALUES (?, ?, ?)
      ON CONFLICT(owner_key, product_id) DO UPDATE SET qty = cart_lines.qty + excluded.qty
    `).run(ownerKey(request), productId, qty);
    response.status(201).json(getCartResponse(request));
  } catch (error) {
    next(error);
  }
});
app.put("/api/cart/:productId", (request, response, next) => {
  try {
    const productId = Number(request.params.productId);
    const { qty } = request.body ?? {};
    if (!Number.isInteger(productId) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new HttpError(400, "Quantity must be a whole number from 1 to 99.");
    }
    const result = db.prepare("UPDATE cart_lines SET qty = ? WHERE owner_key = ? AND product_id = ?")
      .run(qty, ownerKey(request), productId);
    if (!result.changes) throw new HttpError(404, "That item is not in your bag.");
    response.json(getCartResponse(request));
  } catch (error) {
    next(error);
  }
});
app.delete("/api/cart/:productId", (request, response, next) => {
  try {
    const productId = Number(request.params.productId);
    if (!Number.isInteger(productId)) throw new HttpError(400, "Invalid product.");
    db.prepare("DELETE FROM cart_lines WHERE owner_key = ? AND product_id = ?").run(ownerKey(request), productId);
    response.json(getCartResponse(request));
  } catch (error) {
    next(error);
  }
});
app.post("/api/coupons/apply", (request, response, next) => {
  try {
    const code = typeof request.body?.code === "string" ? request.body.code.trim().toUpperCase() : "";
    if (!code) throw new HttpError(400, "Enter a coupon code first.");
    const coupon = findCoupon.get(code);
    if (!coupon) throw new HttpError(400, "That coupon code isn't valid.");
    const { subtotal } = getCartResponse(request);
    if (!subtotal) throw new HttpError(409, "Add an item to your bag before applying a coupon.");
    response.json({ ...coupon, discount: getDiscount(subtotal, coupon) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/orders", requireUser, (request, response) => {
  response.json(db.prepare(`
    SELECT id, subtotal, discount, total, coupon_code, payment_status, created_at
    FROM orders WHERE user_id = ? ORDER BY created_at DESC
  `).all(request.user.id));
});
app.get("/api/orders/:id", requireUser, (request, response) => {
  const order = db.prepare(`
    SELECT id, subtotal, discount, total, coupon_code, payment_status, created_at, shipping_address
    FROM orders WHERE id = ? AND user_id = ?
  `).get(request.params.id, request.user.id);
  if (!order) return response.status(404).json({ error: "Order not found." });
  order.items = db.prepare("SELECT product_name, unit_price, qty FROM order_items WHERE order_id = ?").all(order.id);
  if (order.shipping_address) order.shipping_address = JSON.parse(order.shipping_address);
  return response.json(order);
});

function paymentSignatureMatches(secret, message, signature) {
  if (typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(message).digest();
  const received = Buffer.from(signature, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

app.post("/api/payments/razorpay/order", requireUser, async (request, response, next) => {
  try {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      throw new HttpError(503, "Online payments are not configured. Add Razorpay test credentials to the server environment.");
    }
    const address = request.body?.address ?? {};
    const requiredAddressFields = ["name", "phone", "line1", "city", "state", "postalCode"];
    if (requiredAddressFields.some((field) => typeof address[field] !== "string" || !address[field].trim() || address[field].length > 120)) {
      throw new HttpError(400, "Complete all required delivery address fields.");
    }
    if (!/^\+?[0-9 ()-]{8,20}$/.test(address.phone.trim()) || !/^[0-9A-Za-z -]{4,12}$/.test(address.postalCode.trim())) {
      throw new HttpError(400, "Enter a valid phone number and postal code.");
    }
    const couponCode = typeof request.body?.couponCode === "string" ? request.body.couponCode.trim().toUpperCase() : null;
    const items = getCart(request);
    if (!items.length) throw new HttpError(409, "Your bag is empty.");
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const coupon = couponCode ? findCoupon.get(couponCode) : null;
    if (couponCode && !coupon) throw new HttpError(400, "That coupon code isn't valid.");
    const discount = coupon ? getDiscount(subtotal, coupon) : 0;
    const total = subtotal - discount;
    if (!Number.isSafeInteger(total * 100)) throw new HttpError(400, "Order total is not supported.");

    const receipt = `g-${randomUUID()}`;
    const providerResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: total * 100, currency: "INR", receipt }),
    });
    const providerOrder = await providerResponse.json();
    if (!providerResponse.ok || !providerOrder.id) {
      console.error("Razorpay order creation failed:", providerOrder.error?.description || providerResponse.status);
      throw new HttpError(502, "The payment provider could not start checkout. Please try again.");
    }

    const id = randomUUID();
    const createOrder = db.transaction(() => {
      db.prepare(`
        INSERT INTO orders (id, user_id, subtotal, discount, total, coupon_code, payment_status, razorpay_order_id, shipping_address)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(id, request.user.id, subtotal, discount, total, coupon?.code ?? null, providerOrder.id, JSON.stringify({
        name: address.name.trim(),
        phone: address.phone.trim(),
        line1: address.line1.trim(),
        line2: typeof address.line2 === "string" ? address.line2.trim().slice(0, 120) : "",
        city: address.city.trim(),
        state: address.state.trim(),
        postalCode: address.postalCode.trim(),
      }));
      const insertItem = db.prepare("INSERT INTO order_items (order_id, product_id, product_name, unit_price, qty) VALUES (?, ?, ?, ?, ?)");
      items.forEach((item) => insertItem.run(id, item.id, item.name, item.price, item.qty));
    });
    createOrder();
    response.status(201).json({
      orderId: id,
      razorpayOrderId: providerOrder.id,
      amount: providerOrder.amount,
      currency: providerOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      customer: { name: request.user.name, email: request.user.email },
    });
  } catch (error) {
    next(error);
  }
});

const markOrderPaid = db.transaction((razorpayOrderId, paymentId) => {
  const order = db.prepare("SELECT id, user_id, payment_status FROM orders WHERE razorpay_order_id = ?").get(razorpayOrderId);
  if (!order) throw new HttpError(404, "Payment order not found.");
  if (order.payment_status === "paid") return order.id;
  db.prepare("UPDATE orders SET payment_status = 'paid', razorpay_payment_id = ? WHERE id = ?")
    .run(paymentId, order.id);
  const orderedItems = db.prepare("SELECT product_id, qty FROM order_items WHERE order_id = ? AND product_id IS NOT NULL")
    .all(order.id);
  for (const item of orderedItems) {
    db.prepare(`
      UPDATE cart_lines SET qty = qty - ?
      WHERE owner_key = ? AND product_id = ? AND qty > ?
    `).run(item.qty, `user:${order.user_id}`, item.product_id, item.qty);
    db.prepare(`
      DELETE FROM cart_lines WHERE owner_key = ? AND product_id = ? AND qty <= ?
    `).run(`user:${order.user_id}`, item.product_id, item.qty);
  }
  return order.id;
});

app.post("/api/payments/razorpay/verify", requireUser, (request, response, next) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = request.body ?? {};
    if (!process.env.RAZORPAY_KEY_SECRET) throw new HttpError(503, "Razorpay is not configured.");
    const order = db.prepare("SELECT id, razorpay_order_id, payment_status FROM orders WHERE id = ? AND user_id = ?")
      .get(orderId, request.user.id);
    if (!order || order.razorpay_order_id !== razorpayOrderId) throw new HttpError(400, "Payment order does not match.");
    if (!paymentSignatureMatches(
      process.env.RAZORPAY_KEY_SECRET,
      `${razorpayOrderId}|${razorpayPaymentId}`,
      razorpaySignature,
    )) {
      throw new HttpError(400, "Payment verification failed. Do not retry the payment; contact support if you were charged.");
    }
    const id = markOrderPaid(razorpayOrderId, razorpayPaymentId);
    response.json({ orderId: id, paymentStatus: "paid" });
  } catch (error) {
    next(error);
  }
});

app.post("/api/payments/razorpay/webhook", (request, response, next) => {
  try {
    if (!process.env.RAZORPAY_WEBHOOK_SECRET) throw new HttpError(503, "Payment webhooks are not configured.");
    if (!Buffer.isBuffer(request.rawBody) || !paymentSignatureMatches(
      process.env.RAZORPAY_WEBHOOK_SECRET,
      request.rawBody,
      request.headers["x-razorpay-signature"],
    )) {
      throw new HttpError(400, "Invalid payment webhook signature.");
    }
    const event = request.body;
    const eventId = request.headers["x-razorpay-event-id"];
    if (typeof eventId !== "string" || !event.event) throw new HttpError(400, "Invalid payment event.");
    if (db.prepare("SELECT 1 FROM processed_payment_events WHERE event_id = ?").get(eventId)) {
      return response.json({ received: true, duplicate: true });
    }
    const payment = event.payload?.payment?.entity;
    if (event.event === "payment.captured" && payment?.order_id && payment?.id) {
      markOrderPaid(payment.order_id, payment.id);
    } else if (event.event === "payment.failed" && payment?.order_id) {
      db.prepare(`
        UPDATE orders SET payment_status = 'failed'
        WHERE razorpay_order_id = ? AND payment_status = 'pending'
      `).run(payment.order_id);
    }
    db.prepare("INSERT INTO processed_payment_events (event_id) VALUES (?)").run(eventId);
    return response.json({ received: true });
  } catch (error) {
    next(error);
  }
});

db.exec(`
  CREATE TABLE IF NOT EXISTS processed_payment_events (
    event_id TEXT PRIMARY KEY,
    received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

app.use("/api", (_request, response) => response.status(404).json({ error: "API route not found." }));
app.use((error, _request, response, _next) => {
  if (error instanceof SyntaxError && "body" in error) {
    return response.status(400).json({ error: "Request body must be valid JSON." });
  }
  if (error instanceof HttpError) {
    return response.status(error.status).json({ error: error.message });
  }
  console.error(error);
  return response.status(500).json({ error: "Something went wrong. Please try again." });
});

const buildDirectory = resolve(serverDirectory, "../dist");
app.use(express.static(buildDirectory));
app.get(/^(?!\/api).*/, (_request, response, next) => {
  response.sendFile(join(buildDirectory, "index.html"), (error) => {
    if (error) next(error);
  });
});

app.listen(port, () => {
  console.log(`Gadget Store storefront and API listening on http://localhost:${port}`);
});
