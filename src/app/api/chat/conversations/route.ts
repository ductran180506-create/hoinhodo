// /api/chat/conversations - chỉ điều hướng; xử lý nằm ở src/backend/controllers/chat/conversations.controller.ts
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export { GET, DELETE } from '@/backend/controllers/chat/conversations.controller';
