/**
 * Chuẩn hóa đường dẫn ảnh truyện (phục vụ trực tiếp từ ổ cứng local /api/comic-image hoặc/uploads)
 */
export function toCdnUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  return url;
}

/**
 * Chuẩn hóa mảng đường dẫn ảnh truyện
 */
export function toCdnUrls(urls?: (string | null | undefined)[] | null): string[] {
  if (!Array.isArray(urls)) return [];
  return urls.map(u => toCdnUrl(u)).filter(Boolean);
}
