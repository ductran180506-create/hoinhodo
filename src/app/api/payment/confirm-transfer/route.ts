// /api/payment/confirm-transfer - chỉ điều hướng; xử lý nằm ở src/backend/controllers/payment/confirm-transfer.controller.ts
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export { POST } from '@/backend/controllers/payment/confirm-transfer.controller';
