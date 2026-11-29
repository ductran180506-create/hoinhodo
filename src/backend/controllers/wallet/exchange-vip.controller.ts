// Controller cho /api/wallet/exchange-vip
import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { 
      success: false, 
      message: 'Tính năng đổi điểm sang VIP đang tạm ngưng để đảm bảo quyền lợi độc quyền cho độc giả nạp Gói VIP 39k. Bạn có thể dùng điểm để mở từng tập truyện!' 
    },
    { status: 403 }
  );
}
