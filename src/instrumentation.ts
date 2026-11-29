export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { requireRuntimeSecret } = await import('@/backend/auth/runtime-secrets');
    requireRuntimeSecret('ADMIN_SECRET_KEY');
    requireRuntimeSecret('ADMIN_PASSWORD');
    const { startGmailReconciliation } = await import('@/backend/services/gmail-payment');
    startGmailReconciliation();
  }
}
