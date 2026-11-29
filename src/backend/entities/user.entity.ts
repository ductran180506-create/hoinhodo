import { EntitySchema } from './base.entity';

/**
 * Bảng 1: dbo.Users - Thực thể Độc giả & Định danh tài khoản
 * (Tách biệt khỏi bảng Wallets để chuẩn hóa 3NF)
 */
export type UserRole = 'user' | 'admin';

export interface UserEntity {
  id: string;
  phone: string;
  pin: string;
  name?: string;
  email?: string;
  role?: UserRole;
  vipUntil: string | null; // Thời hạn VIP (ISO 8601)
  createdAt: string;
}

export const UserEntitySchema: EntitySchema<UserEntity> = {
  tableName: 'Users',
  domain: 'identity_wallet',
  description: 'Thông tin tài khoản độc giả / quản trị viên, định danh SĐT/Email, quyền Role và thời hạn gói VIP',
  primaryKey: 'id',
  columns: {
    id: { name: 'Id', sqlType: 'NVARCHAR(100)', primaryKey: true, description: 'Khóa chính User ID / UUID' },
    phone: { name: 'Phone', sqlType: 'NVARCHAR(50)', nullable: true, description: 'Số điện thoại / Username đăng nhập' },
    pin: { name: 'Pin', sqlType: 'NVARCHAR(50)', nullable: true, description: 'Mã PIN / Mật khẩu đăng nhập' },
    name: { name: 'Name', sqlType: 'NVARCHAR(255)', nullable: true, description: 'Tên hiển thị' },
    email: { name: 'Email', sqlType: 'NVARCHAR(255)', nullable: true, description: 'Email' },
    role: { name: 'Role', sqlType: 'NVARCHAR(50)', defaultValue: 'user', description: 'Phân quyền: user | admin' },
    vipUntil: { name: 'VipUntil', sqlType: 'DATETIME2', nullable: true, description: 'Ngày giờ hết hạn VIP' },
    createdAt: { name: 'CreatedAt', sqlType: 'DATETIME2', defaultValue: 'SYSUTCDATETIME()', description: 'Ngày tạo tài khoản' },
  },
};
