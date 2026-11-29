import { NextRequest } from 'next/server';
import { isAuthorizedAdmin } from '@/backend/auth/admin-auth';
import { isSqlWriteConflict } from '@/backend/lib/mssql';
import { db } from '@/backend/repositories/db';
import { chatResponse, chatUserId } from '@/backend/services/chat-store';

const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);

export async function POST(req: NextRequest) {
  try {
    const multipart = req.headers.get('content-type')?.includes('multipart/form-data');
    const body = multipart ? await req.formData() : await req.json().catch(() => null);
    const field = (name: string): unknown => body instanceof FormData ? body.get(name) : body?.[name];
    const sender = field('sender') ?? 'user';
    if (sender !== 'admin' && sender !== 'user') return chatResponse({ success: false, message: 'Người gửi không hợp lệ.' }, 400);

    let actor: Parameters<typeof db.addSupportMessage>[0];
    if (sender === 'admin') {
      if (!isAuthorizedAdmin(req)) return chatResponse({ success: false, message: 'Cần quyền quản trị.' }, 401);
      const conversationId = field('conversationId');
      if (typeof conversationId !== 'string' || !conversationId) {
        return chatResponse({ success: false, message: 'Thiếu mã cuộc trò chuyện.' }, 400);
      }
      actor = { sender, conversationId };
    } else {
      const userId = chatUserId(req);
      if (!userId) return chatResponse({ success: false, message: 'Vui lòng mở lại khung chat.' }, 401);
      const user = db.getUserById(userId);
      actor = { sender, userId, userName: user?.name || `Độc giả ${userId.slice(-4)}` };
    }

    const rawContent = field('content');
    const content = typeof rawContent === 'string' ? rawContent.trim() : '';
    if (content.length > 4000) return chatResponse({ success: false, message: 'Tin nhắn tối đa 4.000 ký tự.' }, 400);

    const file = field('image');
    let imageUrl: string | undefined;
    if (file instanceof File && file.size > 0) {
      if (!imageTypes.has(file.type) || file.size > 10 * 1024 * 1024) {
        return chatResponse({ success: false, message: 'Vui lòng chọn ảnh hợp lệ, tối đa 10 MB.' }, 400);
      }
      imageUrl = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString('base64')}`;
    }
    if (!content && !imageUrl) return chatResponse({ success: false, message: 'Vui lòng nhập nội dung tin nhắn.' }, 400);

    let saved;
    try {
      saved = db.addSupportMessage(actor, content, imageUrl);
    } catch (error) {
      if (!isSqlWriteConflict(error)) throw error;
      saved = db.addSupportMessage(actor, content, imageUrl);
    }
    return saved ? chatResponse({ success: true, ...saved })
      : chatResponse({ success: false, message: 'Không tìm thấy cuộc trò chuyện.' }, 404);
  } catch {
    return chatResponse({ success: false, message: 'Chưa lưu được tin nhắn.' }, 503);
  }
}
