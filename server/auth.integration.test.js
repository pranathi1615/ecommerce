import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import test, { after, before } from "node:test";

const serverDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(serverDirectory, "..");
let directory;
let server;
let baseUrl;

before(async () => {
  directory = await mkdtemp(resolve(tmpdir(), "forme-auth-test-"));
  const portServer = createServer();
  await new Promise((resolveListen) => portServer.listen(0, "127.0.0.1", resolveListen));
  const { port } = portServer.address();
  await new Promise((resolveClose, rejectClose) => portServer.close((error) => error ? rejectClose(error) : resolveClose()));
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["server/index.js"], {
    cwd: repositoryRoot,
    env: {
      ...process.env,
      DATABASE_PATH: resolve(directory, "test.sqlite"),
      PORT: String(port),
      APP_URL: baseUrl,
      SESSION_SECRET: "integration-test-secret-with-at-least-thirty-two-characters",
    },
    stdio: "ignore",
  });
  server.once("error", (error) => {
    throw error;
  });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Test API exited early with code ${server.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
  }
  throw new Error("Test API did not become ready.");
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});

function createClient() {
  let cookie = "";
  return async (path, options = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
    const setCookie = response.headers.getSetCookie().find((value) => value.startsWith("forme_session="));
    if (setCookie) cookie = setCookie.split(";")[0];
    return {
      status: response.status,
      body: response.status === 204 ? null : await response.json(),
    };
  };
}

test("accounts keep carts isolated and merge a guest cart at registration", async () => {
  const guest = createClient();
  const secondGuest = createClient();
  const products = await guest("/api/products");
  assert.equal(products.status, 200);
  assert.equal(products.body.length, 98);
  assert.ok(products.body.every((product) => /Specifications:/i.test(product.description)));
  assert.deepEqual(
    Object.fromEntries(["Computing", "Audio", "Desk setup", "Accessories"].map((category) => [
      category,
      products.body.filter((product) => product.category === category).length,
    ])),
    { Computing: 26, Audio: 24, "Desk setup": 25, Accessories: 23 },
  );
  const providerConfig = await guest("/api/auth/config");
  assert.equal(providerConfig.body.googleConfigured, false);
  assert.equal(providerConfig.body.razorpayConfigured, false);

  const added = await guest("/api/cart", {
    method: "POST",
    body: JSON.stringify({ productId: 1, qty: 2 }),
  });
  assert.equal(added.body.count, 2);

  const registration = await guest("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name: "Test Customer", email: "customer@example.com", password: "correct-horse-42" }),
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.body.user.email, "customer@example.com");
  assert.equal((await guest("/api/cart")).body.items[0].qty, 2);
  assert.equal((await secondGuest("/api/cart")).body.count, 0);

  const coupon = await guest("/api/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ code: "tech10" }),
  });
  assert.equal(coupon.body.discount, 9598);
  assert.equal((await guest("/api/orders")).status, 200);
  assert.equal((await secondGuest("/api/orders")).status, 401);

  const wrongPassword = await guest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "customer@example.com", password: "not-the-password" }),
  });
  assert.equal(wrongPassword.status, 401);

  assert.equal((await guest("/api/auth/logout", { method: "POST", body: "{}" })).status, 204);
  assert.equal((await guest("/api/cart")).body.items[0].qty, 2);
  const login = await guest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "customer@example.com", password: "correct-horse-42" }),
  });
  assert.equal(login.status, 200);
  assert.equal((await guest("/api/cart")).body.items[0].qty, 2);
  const unavailablePayment = await guest("/api/payments/razorpay/order", {
    method: "POST",
    body: JSON.stringify({}),
  });
  assert.equal(unavailablePayment.status, 503);
});
