import { NextRequest } from 'next/server';
import { isAuthorizedAdmin } from '@/backend/auth/admin-auth';
import { db } from '@/backend/repositories/db';
import { chatResponse } from '@/backend/services/chat-store';

export async function GET(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) return chatResponse({ success: false, message: 'Cần quyền quản trị.' }, 401);
  try {
    const conversations = db.getAllConversations().filter(conversation =>
      conversation.lastMessage !== 'Cuộc trò chuyện đã được tạo' || db.getMessagesByConversationId(conversation.id).length > 0
    ).map(conversation => ({
      ...conversation, balance: db.getWallet(conversation.userId).balance, isVip: db.isVip(conversation.userId),
    }));
    return chatResponse({ success: true, conversations });
  } catch {
    return chatResponse({ success: false, message: 'Chưa đọc được danh sách cuộc trò chuyện.' }, 503);
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) return chatResponse({ success: false, message: 'Cần quyền quản trị.' }, 401);
  const conversationId = req.nextUrl.searchParams.get('id');
  if (!conversationId) return chatResponse({ success: false, message: 'Thiếu mã cuộc trò chuyện.' }, 400);
  try {
    if (!db.deleteConversation(conversationId)) return chatResponse({ success: false, message: 'Không tìm thấy cuộc trò chuyện.' }, 404);
    return chatResponse({ success: true });
  } catch {
    return chatResponse({ success: false, message: 'Chưa xóa được cuộc trò chuyện.' }, 503);
  }
}
