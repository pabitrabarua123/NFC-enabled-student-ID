import nodemailer from "nodemailer";
import { requiredEnv } from "@/lib/env";

export async function sendAppEmail(message: { to: string; subject: string; text: string; messageId?: string }) {
  const username = process.env.SMTP_USER?.trim();
  const secure = process.env.SMTP_SECURE === "true";
  const transport = nodemailer.createTransport({
    host: requiredEnv("SMTP_HOST"),
    port: Number(process.env.SMTP_PORT || 587),
    secure,
    requireTLS: Boolean(username && !secure),
    auth: username ? { user: username, pass: requiredEnv("SMTP_PASSWORD") } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  try {
    const result = await transport.sendMail({ from: requiredEnv("SMTP_FROM"), ...message });
    if (!result.accepted.length) throw new Error("SMTP rejected the recipient");
  } finally {
    transport.close();
  }
}

