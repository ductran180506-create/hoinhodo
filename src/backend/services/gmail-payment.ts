import { createHash } from 'node:crypto';
import { ImapFlow } from 'imapflow';
import { simpleParser, type ParsedMail } from 'mailparser';
import { isSqlWriteConflict } from '@/backend/lib/mssql';
import { db } from '@/backend/repositories/db';
import { DEFAULT_BANK_CONFIG } from '@/backend/services/vietqr';
import { orderReconciliationWindowMs } from '@/shared/admin-order-status';

const BANK_DOMAIN = 'sacombank.com.vn';
const DAY = 86_400_000;
const RECONCILIATION_LOOKBACK = 7 * DAY;

export interface SacombankEmailTx {
  uid: string;
  account: string;
  dateStr: string;
  sign: '+' | '-';
  amountVnd: number;
  description: string;
  receivedAt: number;
}

const runtime = globalThis as typeof globalThis & {
  carrotBankScan?: { expiresAt: number; emails: SacombankEmailTx[]; flight?: Promise<SacombankEmailTx[]> };
  carrotBankMailbox?: { generation: string; notices: Map<number, SacombankEmailTx | undefined> };
  carrotBankWorkerStarted?: boolean;
};

function isAuthenticatedBankMail(mail: ParsedMail): boolean {
  const from = mail.from?.value.flatMap(sender => sender.address ? [sender.address.toLowerCase()] : []) ?? [];
  if (from.length !== 1 || !from[0].endsWith(`@${BANK_DOMAIN}`)) return false;
  const googleResult = mail.headerLines
    .find(header => header.key === 'authentication-results' && /^Authentication-Results:\s*mx\.google\.com;/i.test(header.line));
  if (!googleResult) return false;
  const verdict = googleResult.line.replace(/\r?\n[ \t]+/g, ' ');
  return /\bdmarc=pass\b[^;]*\bheader\.from=sacombank\.com\.vn(?=\s|;|$)/i.test(verdict)
    || /\bdkim=pass\b[^;]*\bheader\.(?:i=@|d=)sacombank\.com\.vn(?=\s|;|$)/i.test(verdict);
}

export function parseSacombankNotice(mail: ParsedMail, uid: string, receivedAt: number): SacombankEmailTx | undefined {
  if (!isAuthenticatedBankMail(mail)) return undefined;
  const text = mail.text?.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim() ?? '';
  const account = text.match(/Tài khoản\s*\/\s*Account\s*([\d*Xx]+)/i)?.[1];
  const dateStr = text.match(/Ngày\s*\/\s*Date\s*([\d/]+\s+[\d:]+)/i)?.[1] ?? '';
  const transaction = text.match(/Phát sinh\s*\/\s*Transaction\s*([+-])\s*([\d,.]+)\s*VND/i);
  const description = text.match(/Nội dung\s*\/\s*Description\s*([\s\S]*?)(?:Trân trọng cảm ơn|$)/i)?.[1]?.trim();
  if (!account || !transaction || !description || !Number.isFinite(receivedAt)) return undefined;
  const amountVnd = Number(transaction[2].replace(/[.,]00$/, '').replace(/[.,]/g, ''));
  if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0) return undefined;
  return { uid, account, dateStr, sign: transaction[1] as '+' | '-', amountVnd, description, receivedAt };
}

async function scanMailbox(): Promise<SacombankEmailTx[]> {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
  if (!user || !pass) throw new Error('Missing Gmail configuration');
  const client = new ImapFlow({
    host: 'imap.gmail.com', port: 993, secure: true, auth: { user, pass }, logger: false,
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
  });
  client.on('error', () => {});
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX', { readOnly: true });
    try {
      const uids = await client.search({ since: new Date(Date.now() - RECONCILIATION_LOOKBACK), from: BANK_DOMAIN, subject: 'SACOMBANK' }, { uid: true });
      if (!uids || !uids.length) return [];
      const mailbox = client.mailbox;
      const uidValidity = mailbox ? mailbox.uidValidity.toString() : '';
      const generation = `${user.toLowerCase()}:${uidValidity}`;
      if (runtime.carrotBankMailbox?.generation !== generation) runtime.carrotBankMailbox = { generation, notices: new Map() };
      const notices = runtime.carrotBankMailbox.notices;
      const active = new Set(uids);
      for (const uid of Array.from(notices.keys())) {
        if (!active.has(uid)) notices.delete(uid);
      }
      const unreadByApp = uids.filter(uid => !notices.has(uid));
      for (let start = 0; start < unreadByApp.length; start += 100) {
        const batch = unreadByApp.slice(start, start + 100);
        for await (const message of client.fetch(batch, { source: true, internalDate: true }, { uid: true })) {
          if (!message.source || !message.internalDate) continue;
          const mail = await simpleParser(message.source).catch(() => undefined);
          if (!mail) continue;
          const identity = message.emailId || mail.messageId || `${uidValidity}:${message.uid}`;
          const uid = createHash('sha256').update(`${user.toLowerCase()}:INBOX:${identity}`).digest('hex');
          notices.set(message.uid, parseSacombankNotice(mail, uid, new Date(message.internalDate).getTime()));
        }
      }
      return Array.from(notices.values()).filter((notice): notice is SacombankEmailTx => notice !== undefined);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => client.close());
  }
}

export async function fetchRecentSacombankEmails(force = false): Promise<SacombankEmailTx[]> {
  const cache = runtime.carrotBankScan ??= { expiresAt: 0, emails: [] };
  if (cache.flight) return cache.flight;
  if (!force && Date.now() < cache.expiresAt) return cache.emails;
  cache.flight = scanMailbox().then(emails => {
    cache.emails = emails;
    cache.expiresAt = Date.now() + 15_000;
    return emails;
  }).finally(() => { delete cache.flight; });
  return cache.flight;
}

export async function syncGmailSacombankPayments(targetOrderCode?: string, force = false): Promise<{ matchedOrders: string[]; recentEmails: SacombankEmailTx[] }> {
  const current = db.getAllOrders();
  const ready = current.some(order => (order.status === 'pending' || order.status === 'processing')
    && order.amountVnd > 0 && Date.now() - Date.parse(order.createdAt) <= RECONCILIATION_LOOKBACK + orderReconciliationWindowMs);
  if (!ready) return { matchedOrders: [], recentEmails: [] };

  const recentEmails = await fetchRecentSacombankEmails(force);
  const matchedOrders = new Set<string>();
  if (targetOrderCode && db.getOrderByCode(targetOrderCode)?.status === 'completed') matchedOrders.add(targetOrderCode);
  for (const mail of recentEmails) {
    if (mail.sign !== '+' || mail.account !== DEFAULT_BANK_CONFIG.accountNo) continue;
    const orders = db.getAllOrders();
    if (orders.some(order => order.paymentEmailId === mail.uid)) continue;
    const description = mail.description.toUpperCase();
    const matches = orders.filter(order => {
      if (!order.orderCode || !order.userId) return false;
      const createdAt = Date.parse(order.createdAt);
      return order.amountVnd > 0 && mail.amountVnd >= order.amountVnd
        && mail.receivedAt + 60_000 >= createdAt && mail.receivedAt - createdAt <= orderReconciliationWindowMs
        && description.includes(order.orderCode.toUpperCase());
    });
    if (matches.length !== 1) continue;
    const order = matches[0];
    if (!['pending', 'processing'].includes(order.status)) continue;
    try {
      if (db.completeOrder(order.orderCode, mail.uid)?.status === 'completed') matchedOrders.add(order.orderCode);
    } catch (error) {
      if (isSqlWriteConflict(error)) {
        db.refreshState();
        if (db.getOrderByCode(order.orderCode)?.status === 'completed') matchedOrders.add(order.orderCode);
      } else {
        console.error('[Gmail-Sacombank] Chưa ghi được giao dịch, sẽ thử ở lượt sau', error);
      }
    }
  }
  return { matchedOrders: Array.from(matchedOrders), recentEmails };
}

export function startGmailReconciliation(): void {
  if (runtime.carrotBankWorkerStarted || process.env.GMAIL_RECONCILIATION_ENABLED !== 'true') return;
  runtime.carrotBankWorkerStarted = true;
  const tick = async () => {
    try {
      db.refreshState();
      await syncGmailSacombankPayments();
    } catch {
      console.error('[Gmail-Sacombank] Lượt đối soát thất bại');
    } finally {
      setTimeout(tick, 60_000).unref();
    }
  };
  setTimeout(tick, 15_000).unref();
}
