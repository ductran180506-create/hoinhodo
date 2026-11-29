import { NextRequest } from 'next/server';
import { isAuthorizedAdmin } from '@/backend/auth/admin-auth';
import { db } from '@/backend/repositories/db';
import { chatResponse, chatUserId, startChatGuest } from '@/backend/services/chat-store';

export async function GET(req: NextRequest) {
  try {
    const conversationId = req.nextUrl.searchParams.get('conversationId');
    if (conversationId) {
      if (!isAuthorizedAdmin(req)) return chatResponse({ success: false, message: 'Cần quyền quản trị.' }, 401);
      const conversation = db.getConversationById(conversationId);
      if (!conversation) return chatResponse({ success: false, message: 'Không tìm thấy cuộc trò chuyện.' }, 404);
      return chatResponse({ success: true, conversation, messages: db.getMessagesByConversationId(conversation.id) });
    }

    const userId = chatUserId(req);
    const conversation = userId ? db.getConversationByUserId(userId) : undefined;
    const response = chatResponse({
      success: true, conversation: conversation ?? null,
      messages: conversation ? db.getMessagesByConversationId(conversation.id) : [],
    });
    return userId ? response : startChatGuest(req, response);
  } catch {
    return chatResponse({ success: false, message: 'Chưa đọc được tin nhắn.' }, 503);
  }
}
