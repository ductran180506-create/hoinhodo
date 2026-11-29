import { normalizeGmail } from '@/backend/services/gmail-verification';

function readLegacyGoogleAccounts() {
  try {
    const value: unknown = JSON.parse(process.env.LEGACY_GOOGLE_ACCOUNTS || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return new Map<string, string>();
    return new Map(Object.entries(value).flatMap(([id, email]) => {
      const gmail = typeof email === 'string' ? normalizeGmail(email) : null;
      return gmail && id ? [[id, gmail] as const] : [];
    }));
  } catch {
    return new Map<string, string>();
  }
}

const legacyGoogleAccounts = readLegacyGoogleAccounts();

export function isKnownLegacyGoogleId(userId: string): boolean {
  return legacyGoogleAccounts.has(userId);
}

export function hasReaderLoginCredential(pin?: string): boolean {
  // Legacy jobs assigned these values to profiles without login credentials.
  return Boolean(pin && pin !== '0000' && pin !== '1234');
}

export function findKnownLegacyGoogleId(verifiedEmail: string): string | undefined {
  const email = normalizeGmail(verifiedEmail);
  if (!email) return undefined;
  return Array.from(legacyGoogleAccounts).find(([, accountEmail]) => accountEmail === email)?.[0];
}
