import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { NextRequest, NextResponse } from 'next/server';
import { setReaderSession } from '@/backend/auth/reader-session';
import { db } from '@/backend/repositories/db';
import { signInVerifiedReader } from '@/backend/repositories/reader-identities';
import { normalizeGmail, normalizeReaderEmail } from '@/backend/services/gmail-verification';

const cookie = 'reader_google_oauth';
const maxAge = 10 * 60;
const randomToken = () => randomBytes(32).toString('base64url');

function configuration() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const target = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !target) return null;
  try {
    const redirect = new URL(target);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(redirect.hostname);
    if (redirect.pathname !== '/api/auth/google/callback' || redirect.search || redirect.hash || redirect.username || redirect.password
      || (redirect.protocol !== 'https:' && !(loopback && redirect.protocol === 'http:'))) return null;
    return { clientId, clientSecret, redirect };
  } catch {
    return null;
  }
}

export function googleReaderEnabled(req: NextRequest) {
  const config = configuration();
  return config !== null && isRedirectOrigin(req, config.redirect);
}

function isRedirectOrigin(req: NextRequest, redirect: URL) {
  if (redirect.hostname === '127.0.0.1' || redirect.hostname === '[::1]' || redirect.hostname === 'localhost') {
    // NextRequest normalizes loopback URLs. The browser still scopes cookies to the original host.
    return req.nextUrl.protocol === redirect.protocol && req.headers.get('host') === redirect.host;
  }
  return req.nextUrl.origin === redirect.origin;
}

export function startGoogleReader(req: NextRequest) {
  const config = configuration();
  if (!config || !isRedirectOrigin(req, config.redirect)) {
    return NextResponse.json({ message: 'Đăng nhập Google chưa được cấu hình cho địa chỉ web này.' }, { status: 503 });
  }
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken();
  const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  auth.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirect.href, response_type: 'code', scope: 'openid email',
    state, nonce, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  }).toString();
  const response = NextResponse.redirect(auth);
  response.cookies.set(cookie, `${state}.${nonce}.${verifier}.${Date.now()}`, {
    httpOnly: true, sameSite: 'lax', secure: config.redirect.protocol === 'https:', path: '/api/auth/google/callback', maxAge,
  });
  return response;
}

export async function finishGoogleReader(req: NextRequest) {
  const config = configuration();
  if (!config || !isRedirectOrigin(req, config.redirect)) return NextResponse.json({ message: 'Google chưa được cấu hình.' }, { status: 503 });
  const secure = config.redirect.protocol === 'https:';
  const finish = (pathname: string) => {
    const response = NextResponse.redirect(new URL(pathname, config.redirect));
    response.cookies.set(cookie, '', { httpOnly: true, sameSite: 'lax', secure, path: '/api/auth/google/callback', maxAge: 0 });
    return response;
  };
  const fail = () => finish('/?reader_auth=google-error');
  const [state, nonce, verifier, timestamp] = (req.cookies.get(cookie)?.value || '').split('.');
  const actual = req.nextUrl.searchParams.get('state');
  const code = req.nextUrl.searchParams.get('code');
  const age = Date.now() - Number(timestamp);
  if (!actual || !code || !state || !nonce || !verifier || !Number.isFinite(age) || age < 0 || age > maxAge * 1000
    || Buffer.byteLength(actual) !== Buffer.byteLength(state) || !timingSafeEqual(Buffer.from(actual), Buffer.from(state))) return fail();
  try {
    const client = new OAuth2Client(config.clientId, config.clientSecret, config.redirect.href);
    const { tokens } = await client.getToken({ code, codeVerifier: verifier });
    if (!tokens.id_token) return fail();
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.clientId });
    const claims = ticket.getPayload() as (TokenPayload & { nonce?: string }) | undefined;
    if (!claims?.sub || !claims.email_verified || claims.nonce !== nonce) return fail();
    const email = normalizeReaderEmail(claims.email);
    if (!email || (!normalizeGmail(email) && !claims.hd)) return finish('/?reader_auth=email-required');
    const account = await signInVerifiedReader(email, 'register', claims.sub);
    if (account.status === 'review') return finish('/xac-minh-gmail');
    if (!account.userId) return fail();
    db.refreshState();
    if (!db.getUserById(account.userId)) return fail();
    const response = finish('/');
    setReaderSession(response, account.userId, Boolean(account.restored), secure);
    return response;
  } catch {
    return fail();
  }
}
