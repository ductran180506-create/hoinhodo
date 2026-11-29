// /api/chapter/list - chỉ điều hướng; xử lý nằm ở src/backend/controllers/chapter/list.controller.ts
export const dynamic = 'force-dynamic';
export const revalidate = 60;
export { GET } from '@/backend/controllers/chapter/list.controller';
