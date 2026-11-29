export const customerFilterOptions = [
  { value: 'all', label: '👥 Tất cả' },
  { value: 'registered', label: '📱 Đã đăng ký' },
  { value: 'recharged', label: '💰 Đã nạp tiền' },
  { value: 'google', label: '🌐 Google' },
  { value: 'phone', label: '🔑 SĐT / Tên đăng nhập' },
  { value: 'banking', label: '🏦 Khách chuyển khoản / QR' },
  { value: 'guest', label: '👤 Khách vãng lai' },
  { value: 'vip', label: '👑 Thành viên VIP' },
] as const;

export type CustomerFilter = (typeof customerFilterOptions)[number]['value'];

interface Customer {
  id: string;
  name?: string;
  phone?: string;
  role?: string;
  hasLoginCredential?: boolean;
  hasAuthAccount?: boolean;
  isGoogle?: boolean;
  totalRechargedVnd?: number;
  isVip?: boolean;
}

export function isAdminCustomer(user: Customer): boolean {
  return user.role === 'admin' || user.phone === 'admin' || user.phone === 'quantri'
    || user.id === 'admin-root' || user.id === 'admin-sub';
}

export function isRealRegisteredUser(user: Customer): boolean {
  return Boolean(isAdminCustomer(user) || user.hasLoginCredential || user.hasAuthAccount || user.isGoogle);
}

export function isBankingCustomer(user: Customer): boolean {
  if (isRealRegisteredUser(user)) return false;

  return (user.totalRechargedVnd ?? 0) > 0 || user.id.toLowerCase().startsWith('customer-')
    || /khách mbbank|chuyển khoản banking|độc giả chuyển khoản/i.test(user.name ?? '');
}

export function isGuestUser(user: Customer): boolean {
  return !isRealRegisteredUser(user) && !isBankingCustomer(user);
}

export function matchesCustomerFilter(user: Customer, filter: CustomerFilter): boolean {
  switch (filter) {
    case 'all': return true;
    case 'registered': return isRealRegisteredUser(user);
    case 'recharged': return (user.totalRechargedVnd ?? 0) > 0;
    case 'google': return user.isGoogle === true;
    case 'phone': return Boolean(user.hasLoginCredential || isAdminCustomer(user));
    case 'banking': return isBankingCustomer(user);
    case 'guest': return isGuestUser(user);
    case 'vip': return user.isVip === true;
  }
}
