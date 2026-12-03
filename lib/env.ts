export function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export function appUrl(pathname: string): string {
  const base = new URL(process.env.APP_URL ?? "http://localhost:3000");
  if (base.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(base.hostname)) {
    throw new Error("APP_URL must use HTTPS outside localhost");
  }
  return new URL(pathname, base).toString();
}

export function localDemoService(): URL | undefined {
  if (process.env.NODE_ENV !== "development" || process.env.CAMPUS_LOCAL_DEMO !== "1") return;
  const url = new URL(requiredEnv("CAMPUS_DEMO_SERVICE_URL"));
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port) {
    throw new Error("The demo service must be on loopback");
  }
  return url;
}

export function appConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY && process.env.SUPABASE_SECRET_KEY);
}
