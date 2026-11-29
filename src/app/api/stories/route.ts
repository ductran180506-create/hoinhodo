// /api/stories - chỉ điều hướng; xử lý nằm ở src/backend/controllers/stories.controller.ts
export const dynamic = 'force-dynamic';
export const revalidate = 60;
export { GET } from '@/backend/controllers/stories.controller';
