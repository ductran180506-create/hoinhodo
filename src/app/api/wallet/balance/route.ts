// /api/wallet/balance - chỉ điều hướng; xử lý nằm ở src/backend/controllers/wallet/balance.controller.ts
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export { GET } from '@/backend/controllers/wallet/balance.controller';
