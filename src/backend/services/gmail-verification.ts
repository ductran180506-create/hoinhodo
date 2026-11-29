import { createHmac, randomInt } from 'node:crypto';
import nodemailer from 'nodemailer';

export function normalizeGmail(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 254) return null;
  const match = /^([a-z0-9]+(?:\.[a-z0-9]+)*)(?:\+[a-z0-9._-]+)?@(?:gmail|googlemail)\.com$/i.exec(value.trim());
  if (!match) return null;
  const account = match[1].toLowerCase().replace(/\./g, '');
  return account.length <= 64 ? `${account}@gmail.com` : null;
}

export function createGmailCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function normalizeReaderEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)) return null;
  if (/@(?:gmail|googlemail)\.com$/.test(email)) return normalizeGmail(email);
  return email;
}

export function hashGmailCode(id: string, code: string): string {
  const secret = process.env.ADMIN_SECRET_KEY;
  if (!secret) throw new Error('Missing Gmail verification secret');
  return createHmac('sha256', secret).update(`paid-guest-gmail:${id}:${code}`).digest('hex');
}

export async function sendGmailCode(email: string, code: string): Promise<void> {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
  if (!user || !pass) throw new Error('Missing Gmail sender configuration');

  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  await transport.sendMail({
    from: { name: 'Hồi Đó Nhớ', address: user },
    to: email,
    subject: 'Mã xác minh email của Hồi Đó Nhớ',
    text: `Mã xác minh của bạn là ${code}. Mã có hiệu lực trong 10 phút.\nNếu bạn không yêu cầu mã này, hãy bỏ qua email.`,
  });
}
