import { createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { createServer as createSmtp } from "node:net";
import { once } from "node:events";
import Stripe from "stripe";

export const demoKeys = {
  publishable: "local-demo-publishable",
  storage: "local-demo-storage",
  stripe: "sk_test_campus_local_demo",
  webhook: "whsec_campus_local_demo",
};

const loopback = "127.0.0.1";

async function listen(server) {
  const ready = once(server, "listening");
  server.listen(0, loopback);
  await ready;
  return server.address().port;
}

function json(response, value, status = 200) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]
  ));
}

function html(response, title, contents, status = 200) {
  response.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  response.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)}</title><style>
    body{background:#f5f8f5;color:#112d2f;font:1rem/1.6 system-ui,sans-serif;margin:0;padding:32px 18px}
    main{margin:auto;max-width:680px;background:#fff;border:1px solid #d9e5df;border-radius:16px;padding:28px}
    h1{line-height:1.2;margin-top:0}a{color:#17584d;font-weight:700;text-underline-offset:3px}
    article{border-top:1px solid #d9e5df;padding-block:12px}article p{margin:4px 0}
    .actions{display:flex;flex-wrap:wrap;gap:12px}form{margin:0}
    button{background:#17584d;border:0;border-radius:8px;padding:10px 16px;color:white;font:inherit;cursor:pointer}
  </style><main><h1>${escapeHtml(title)}</h1>${contents}</main></html>`);
}

function changePassword(account, password) {
  account.salt = randomBytes(16);
  account.passwordHash = scryptSync(password, account.salt, 32);
}

export async function startDemoServices(appUrl) {
  const stripe = new Stripe(demoKeys.stripe);
  const sessionKey = randomBytes(32);
  const users = new Map();
  const sessions = new Map();
  const codes = new Map();
  const recoveryCodes = new Map();
  const assets = new Map();
  const inbox = [];
  const checkouts = new Map();
  const checkoutKeys = new Map();
  let bucket;
  let serviceUrl;

  function makeSession(user) {
    const now = Math.floor(Date.now() / 1_000);
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({ sub: user.id, exp: now + 3_600, iat: now, jti: randomUUID(), role: "authenticated", aud: "authenticated" })).toString("base64url");
    const signature = createHmac("sha256", sessionKey).update(`${header}.${payload}`).digest("base64url");
    const token = `${header}.${payload}.${signature}`;
    sessions.set(token, user);
    return { access_token: token, refresh_token: randomUUID(), token_type: "bearer", expires_in: 3_600, user };
  }

  function localAppUrl(value) {
    if (!value) return appUrl;
    const url = new URL(value, appUrl);
    return url.origin === appUrl ? url.href : appUrl;
  }

  function issueEmailLink(user, type, redirect) {
    const id = randomUUID();
    const link = new URL("/auth/confirm", appUrl);
    link.searchParams.set("token_hash", id);
    link.searchParams.set("type", type);
    link.searchParams.set("redirect_to", localAppUrl(redirect));
    codes.set(id, { user, type });
    return { token: id, link: link.href };
  }

  function sendLink(user, type, redirect) {
    const { link } = issueEmailLink(user, type, redirect);
    inbox.unshift({
      recipient: user.email,
      subject: type === "invite" ? "Your staff invitation" : type === "email" ? "Verify your student email" : "Reset your password",
      link,
    });
  }

  async function completeCheckout(session) {
    session.status = "complete";
    session.payment_status = "paid";
    const payload = JSON.stringify({
      id: `evt_${session.id}`, object: "event", type: "checkout.session.completed", data: { object: session },
    });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: demoKeys.webhook });
    const response = await fetch(`${appUrl}/api/stripe/webhook`, {
      method: "POST", body: payload, headers: { "stripe-signature": signature }, signal: AbortSignal.timeout(15_000),
    });
    return response.ok;
  }

  const http = createServer(async (request, response) => {
    try {
      if (request.headers.host !== new URL(serviceUrl).host) {
        json(response, { msg: "Use the loopback demo address" }, 400);
        return;
      }

      const url = new URL(request.url, serviceUrl);
      const path = url.pathname;
      const method = request.method;
      const token = request.headers.authorization?.replace(/^Bearer /, "");
      const user = sessions.get(token);

      if (path === "/inbox" && method === "GET") {
        const messages = inbox.map(({ recipient, subject, link }) => `<article><strong>${escapeHtml(subject)}</strong><p>To ${escapeHtml(recipient)}</p>
          ${link ? `<a href="${escapeHtml(link)}">Open email link</a>` : ""}</article>`).join("");
        html(response, "Demo inbox", `<p>Account links, staff invitations, and payment emails appear here during this session.</p>
          <p><a href="${appUrl}">Return to Campus ID</a></p>${messages || "<p>No messages yet. Create a student account to get a verification link.</p>"}`);
        return;
      }

      const body = Buffer.concat(await Array.fromAsync(request));
      if (path === "/auth/v1/invite" && method === "POST") {
        if (token !== demoKeys.storage) {
          json(response, { msg: "Unauthorized" }, 401);
          return;
        }
        const { email } = JSON.parse(body);
        if (users.has(email)) {
          json(response, { msg: "User already registered", error_code: "email_exists" }, 422);
          return;
        }
        const account = {
          user: { id: randomUUID(), email, aud: "authenticated", role: "authenticated", user_metadata: {}, app_metadata: {}, created_at: new Date().toISOString() },
        };
        changePassword(account, randomBytes(32).toString("base64url"));
        users.set(email, account);
        sendLink(account.user, "invite", url.searchParams.get("redirect_to"));
        json(response, account.user);
        return;
      }

      if (path === "/auth/v1/admin/generate_link" && method === "POST") {
        if (token !== demoKeys.storage) {
          json(response, { msg: "Unauthorized" }, 401);
          return;
        }
        const { email, type } = JSON.parse(body);
        const account = users.get(email);
        if (!account || type !== "recovery") {
          json(response, { msg: "User not found", error_code: "user_not_found" }, 404);
          return;
        }
        const recovery = issueEmailLink(account.user, "recovery", url.searchParams.get("redirect_to"));
        json(response, { ...account.user, action_link: recovery.link, hashed_token: recovery.token, verification_type: "recovery" });
        return;
      }

      if (path.startsWith("/auth/v1/admin/users/") && method === "GET") {
        if (token !== demoKeys.storage) {
          json(response, { msg: "Unauthorized" }, 401);
          return;
        }
        const id = path.split("/").at(-1);
        const account = [...users.values()].find(({ user }) => user.id === id);
        json(response, account?.user ?? { msg: "User not found", error_code: "user_not_found" }, account ? 200 : 404);
        return;
      }

      if (path === "/auth/v1/signup" && method === "POST") {
        const { email, password } = JSON.parse(body);
        let account = users.get(email);
        if (!account) {
          account = { user: { id: randomUUID(), email, aud: "authenticated", role: "authenticated", user_metadata: {}, app_metadata: {}, created_at: new Date().toISOString() } };
          changePassword(account, password);
          users.set(email, account);
        }
        if (!account.user.email_confirmed_at) sendLink(account.user, "email", url.searchParams.get("redirect_to"));
        json(response, account.user);
        return;
      }

      if (path === "/auth/v1/verify" && method === "POST") {
        const { token_hash: hash, type } = JSON.parse(body);
        const pending = codes.get(hash);
        if (!pending || pending.type !== type) {
          json(response, { msg: "Invalid or expired link" }, 403);
          return;
        }
        codes.delete(hash);
        pending.user.email_confirmed_at ??= new Date().toISOString();
        json(response, makeSession(pending.user));
        return;
      }

      if (path === "/auth/v1/token" && method === "POST") {
        if (url.searchParams.get("grant_type") === "pkce") {
          const { auth_code: code, code_verifier: verifier } = JSON.parse(body);
          const recovery = recoveryCodes.get(code);
          const challenge = typeof verifier !== "string" ? null
            : recovery?.method === "plain" ? verifier : createHash("sha256").update(verifier).digest("base64url");
          if (!recovery || recovery.challenge !== challenge) {
            json(response, { msg: "Invalid recovery code or verifier" }, 400);
            return;
          }
          recoveryCodes.delete(code);
          recovery.user.email_confirmed_at ??= new Date().toISOString();
          json(response, makeSession(recovery.user));
          return;
        }
        const { email, password } = JSON.parse(body);
        const account = users.get(email);
        if (!account || typeof password !== "string" || !timingSafeEqual(account.passwordHash, scryptSync(password, account.salt, 32))) {
          json(response, { msg: "Invalid email or password" }, 400);
          return;
        }
        if (!account.user.email_confirmed_at) {
          json(response, { msg: "Email not confirmed", error_code: "email_not_confirmed" }, 400);
          return;
        }
        json(response, makeSession(account.user));
        return;
      }

      if (path === "/auth/v1/user" && user) {
        if (method === "PUT") changePassword(users.get(user.email), JSON.parse(body).password);
        json(response, user);
        return;
      }

      if (path === "/auth/v1/recover" && method === "POST") {
        const { email, code_challenge: challenge, code_challenge_method: method } = JSON.parse(body);
        const account = users.get(email);
        const destination = url.searchParams.get("redirect_to");
        if (account && challenge) {
          const code = randomUUID();
          const link = new URL(localAppUrl(destination));
          link.searchParams.set("code", code);
          recoveryCodes.set(code, { user: account.user, challenge, method });
          inbox.unshift({ recipient: email, subject: "Reset your password", link: link.href });
        } else if (account) {
          sendLink(account.user, "recovery", destination);
        }
        json(response, {});
        return;
      }

      if (path === "/auth/v1/logout" && method === "POST") {
        sessions.delete(token);
        response.writeHead(204).end();
        return;
      }

      if (path.startsWith("/storage/v1/")) {
        if (token !== demoKeys.storage) {
          json(response, { msg: "Unauthorized" }, 401);
          return;
        }
        if (path === "/storage/v1/bucket" && method === "POST") {
          bucket = JSON.parse(body);
          json(response, { name: bucket.name });
          return;
        }
        if (path.startsWith("/storage/v1/bucket/")) {
          json(response, bucket ?? { msg: "Bucket not found" }, bucket ? 200 : 404);
          return;
        }

        const key = path.replace(/^\/storage\/v1\/object\/(?:authenticated\/)?[^/]+\/?/, "");
        if (method === "GET" && assets.has(key)) {
          const asset = assets.get(key);
          response.writeHead(200, { "Content-Type": asset.type, "Cache-Control": "no-store" });
          response.end(asset.body);
          return;
        }
        if (method === "POST" || method === "PUT") {
          assets.set(key, { type: request.headers["content-type"], body });
          json(response, { Key: key, Id: randomUUID() });
          return;
        }
        if (method === "DELETE") {
          for (const item of JSON.parse(body).prefixes) assets.delete(item);
          json(response, []);
          return;
        }
      }

      if (path.startsWith("/v1/checkout/sessions")) {
        if (token !== demoKeys.stripe) {
          json(response, { error: { message: "Invalid demo key" } }, 401);
          return;
        }

        if (path === "/v1/checkout/sessions" && method === "POST") {
          const idempotencyKey = request.headers["idempotency-key"];
          let session = checkoutKeys.get(idempotencyKey);
          if (!session) {
            const params = new URLSearchParams(body.toString());
            const id = "cs_test_" + randomUUID();
            session = {
              id, mode: "payment", status: "open", payment_status: "unpaid",
              url: `${serviceUrl}/checkout/${id}`,
              client_reference_id: params.get("client_reference_id"),
              metadata: { paymentId: params.get("metadata[paymentId]"), attempt: params.get("metadata[attempt]") },
              amount_total: Number(params.get("line_items[0][price_data][unit_amount]")),
              currency: params.get("line_items[0][price_data][currency]"),
              success: localAppUrl(params.get("success_url")),
              cancel: localAppUrl(params.get("cancel_url")),
            };
            checkoutKeys.set(idempotencyKey, session);
            checkouts.set(id, session);
          }
          json(response, session);
          return;
        }

        const session = checkouts.get(path.split("/").at(-1));
        json(response, session ?? { error: { message: "Demo session not found" } }, session ? 200 : 404);
        return;
      }

      if (path.startsWith("/checkout/")) {
        const session = checkouts.get(path.split("/")[2]);
        if (!session) {
          html(response, "Checkout unavailable", `<a href="${appUrl}">Return to Campus ID</a>`, 404);
          return;
        }
        if (method === "POST" && path.endsWith("/pay")) {
          if (!(await completeCheckout(session))) {
            html(response, "Payment still processing", `<p>Return to your application and check your payment status.</p><a href="${escapeHtml(session.success)}">View payment status</a>`, 502);
            return;
          }
          response.writeHead(303, { Location: session.success }).end();
          return;
        }
        const fee = new Intl.NumberFormat("en", { style: "currency", currency: session.currency }).format(session.amount_total / 100);
        html(response, "Demo checkout", `<p>Student ID card · ${escapeHtml(fee)}</p><p>This simulates payment using test data. No card details are needed.</p>
          <div class="actions"><form action="${escapeHtml(path)}/pay" method="post"><button type="submit">Complete demo payment</button></form>
          <a href="${escapeHtml(session.cancel)}">Cancel checkout</a></div>`);
        return;
      }

      json(response, { msg: "Not found" }, path.startsWith("/auth/") ? 401 : 404);
    } catch {
      console.error("A local demo service could not process the request.");
      json(response, { msg: "Demo service error" }, 500);
    }
  });

  const smtp = createSmtp((socket) => {
    socket.on("error", () => socket.destroy());
    socket.setEncoding("utf8");
    socket.write("220 localhost Campus ID Demo\r\n");
    let input = "";
    let recipient = "";
    let message = null;
    socket.on("data", (chunk) => {
      input += chunk;
      while (input.includes("\r\n")) {
        const end = input.indexOf("\r\n");
        const line = input.slice(0, end);
        input = input.slice(end + 2);
        if (message !== null) {
          if (line !== ".") {
            message += line + "\n";
            continue;
          }
          const subject = /^Subject: (.+)$/m.exec(message)?.[1];
          const plainText = message.replace(/=\n/g, "").replace(/=([\da-f]{2})/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
          const link = /^https?:\/\/[^\n]+$/m.exec(plainText)?.[0];
          if (subject) inbox.unshift({ recipient, subject, link: link && localAppUrl(link) });
          message = null;
          socket.write("250 Accepted\r\n");
        } else if (line === "DATA") {
          message = "";
          socket.write("354 Send mail\r\n");
        } else if (line === "QUIT") {
          socket.end("221 Bye\r\n");
        } else {
          recipient = /^RCPT TO:<([^>]+)>/i.exec(line)?.[1] ?? recipient;
          socket.write("250 localhost\r\n");
        }
      }
    });
  });

  const [httpPort, smtpPort] = await Promise.all([listen(http), listen(smtp)]);
  serviceUrl = `http://${loopback}:${httpPort}`;
  return { serviceUrl, smtpPort, close() { http.close(); smtp.close(); } };
}
