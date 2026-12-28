import "server-only";
import nodemailer from "nodemailer";

type Mail = { to: string; subject: string; text: string; replyTo?: string };

/**
 * Sends through any SMTP account (a Gmail App Password works). When MAIL_OUTBOX is set,
 * as it is by `npm run local`, messages are saved to that folder instead of being sent.
 */
export async function sendMail({ to, subject, text, replyTo }: Mail) {
  const outbox = process.env.MAIL_OUTBOX;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!outbox && !(user && pass)) throw new Error("Email is not set up. Add SMTP_USER and SMTP_PASS.");

  const transport = outbox
    ? nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" })
    : nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: Number(process.env.SMTP_PORT || 465),
        secure: Number(process.env.SMTP_PORT || 465) === 465,
        auth: { user, pass },
        connectionTimeout: 12000,
      });

  const info = await transport.sendMail({
    from: { name: "MAYURA WORKS website", address: user || "website@localhost" },
    to,
    subject: subject.replace(/[\r\n]+/g, " ").slice(0, 180),
    text,
    replyTo,
  });

  if (outbox) {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    await mkdir(outbox, { recursive: true });
    await writeFile(join(outbox, `${Date.now()}.eml`), (info as unknown as { message: Buffer }).message);
  }
}
