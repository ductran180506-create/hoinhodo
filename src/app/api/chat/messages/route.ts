// /api/chat/messages - chỉ điều hướng; xử lý nằm ở src/backend/controllers/chat/messages.controller.ts
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export { GET } from '@/backend/controllers/chat/messages.controller';
