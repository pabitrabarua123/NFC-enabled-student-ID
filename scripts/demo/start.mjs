import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import { demoKeys, startDemoServices } from "./providers.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const node = process.execPath;
const processes = new Set();
let postgres;
let services;
let stopping = false;

function reservePort(preferred, host = "127.0.0.1") {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(preferred, host, () => {
      const { port } = server.address();
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function webPort() {
  for (const port of [3001, 3002]) {
    try {
      await reservePort(port);
      await reservePort(port, "::1").catch((error) => {
        if (error.code !== "EAFNOSUPPORT" && error.code !== "EADDRNOTAVAIL") throw error;
      });
      return port;
    } catch (error) {
      if (error.code !== "EADDRINUSE") throw error;
    }
  }
  return reservePort(0);
}

function run(script, args, env) {
  const child = spawn(node, [join(root, script), ...args], { cwd: root, env, stdio: "inherit", windowsHide: true });
  processes.add(child);
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => {
      processes.delete(child);
      if (code === 0 || stopping) resolve();
      else reject(new Error(`${script} stopped with exit code ${code ?? "unknown"}`));
    });
  });
}

async function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of processes) child.kill();
  services?.close();
  if (postgres) await postgres.stop().catch(() => {});
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => { void stop(); });
}

try {
  const [port, dbPort] = await Promise.all([webPort(), reservePort(0)]);
  const appUrl = `http://127.0.0.1:${port}`;
  const directory = await mkdtemp(join(tmpdir(), "campus-id-demo-"));
  const password = randomBytes(24).toString("base64url");
  const connection = `postgresql://campus_demo:${password}@127.0.0.1:${dbPort}/student_id?schema=student_id`;
  services = await startDemoServices(appUrl);

  postgres = new EmbeddedPostgres({
    databaseDir: join(directory, "postgres"),
    user: "campus_demo",
    password,
    port: dbPort,
    persistent: false,
    onLog: () => {},
    onError: () => console.error("A local PostgreSQL operation reported an error."),
  });
  await postgres.initialise();
  await postgres.start();
  await postgres.createDatabase("student_id");
  if (stopping) throw new Error("Demo stopped");

  const env = {
    ...process.env,
    NODE_ENV: "development",
    CAMPUS_LOCAL_DEMO: "1",
    CAMPUS_DEMO_SERVICE_URL: services.serviceUrl,
    APP_URL: appUrl,
    DATABASE_URL: connection,
    DIRECT_URL: connection,
    SUPABASE_URL: services.serviceUrl,
    SUPABASE_PUBLISHABLE_KEY: demoKeys.publishable,
    SUPABASE_SECRET_KEY: demoKeys.storage,
    SUPABASE_BUCKET: "campus-id-demo",
    STRIPE_SECRET_KEY: demoKeys.stripe,
    STRIPE_WEBHOOK_SECRET: demoKeys.webhook,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(services.smtpPort),
    SMTP_FROM: "demo@localhost",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    SMTP_SECURE: "false",
    NEXT_TELEMETRY_DISABLED: "1",
  };

  await run("node_modules/prisma/build/index.js", ["migrate", "deploy"], env);
  for (const [slug, name, address] of [
    ["demo-academy", "Demo Academy", "school-admin@example.com"],
    ["west-academy", "West Academy", "west-admin@example.com"],
  ]) {
    await run("node_modules/tsx/dist/cli.mjs", ["scripts/setup-demo.ts", slug, name], env);
    await run("node_modules/tsx/dist/cli.mjs", ["scripts/setup-school-admin.ts", slug, address], env);
  }
  await run("node_modules/tsx/dist/cli.mjs", ["scripts/setup-super-admin.ts", "super-admin@example.com"], env);
  if (stopping) throw new Error("Demo stopped");

  console.log(`\nCampus ID demo: ${appUrl}`);
  console.log(`Demo inbox: ${services.serviceUrl}/inbox`);
  console.log("Use sample data. Demo records reset when you stop the terminal.\n");
  await Promise.race([
    run("node_modules/tsx/dist/cli.mjs", ["scripts/worker.ts"], env),
    run("node_modules/next/dist/bin/next", ["dev", "--hostname", "127.0.0.1", "--port", String(port)], env),
  ]);
} catch (error) {
  if (!stopping) {
    console.error("The local demo could not start.", error.message);
    process.exitCode = 1;
  }
} finally {
  await stop();
}
