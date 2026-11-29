import { NextRequest } from 'next/server';
import { isAuthorizedAdmin } from '@/backend/auth/admin-auth';
import { db } from '@/backend/repositories/db';
import { chatResponse, chatUserId } from '@/backend/services/chat-store';

export async function POST(req: NextRequest) {
  try {
    const { conversationId, reader } = await req.json().catch(() => ({})) ?? {};
    if (typeof conversationId !== 'string' || (reader !== 'admin' && reader !== 'user')) {
      return chatResponse({ success: false, message: 'Dữ liệu cuộc trò chuyện không hợp lệ.' }, 400);
    }
    const userId = reader === 'user' ? chatUserId(req) : null;
    if (reader === 'admin' ? !isAuthorizedAdmin(req) : !userId) {
      return chatResponse({ success: false, message: 'Phiên chat không hợp lệ.' }, 401);
    }
    const conversation = db.getConversationById(conversationId);
    if (!conversation || (reader === 'user' && conversation.userId !== userId)) {
      return chatResponse({ success: false, message: 'Không tìm thấy cuộc trò chuyện.' }, 404);
    }
    db.markConversationRead(conversationId, reader);
    return chatResponse({ success: true });
  } catch {
    return chatResponse({ success: false, message: 'Chưa đánh dấu được tin nhắn.' }, 503);
  }
}
