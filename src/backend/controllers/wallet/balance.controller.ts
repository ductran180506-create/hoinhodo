import { NextRequest } from 'next/server';
import { paymentResponse, requirePaymentReader } from '@/backend/auth/payment-access';
import { getUserBalanceAndVip } from '@/backend/services/vip-server';

export async function GET(req: NextRequest) {
  try {
    const reader = requirePaymentReader(req, req.nextUrl.searchParams.get('userId'));
    if (reader.response) return reader.response;
    const wallet = await getUserBalanceAndVip(reader.userId);
    return paymentResponse({ success: true, ...wallet });
  } catch {
    return paymentResponse({ success: false, message: 'Chưa đọc được số dư.' }, 503);
  }
}
