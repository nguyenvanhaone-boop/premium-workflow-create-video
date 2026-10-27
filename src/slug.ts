// Bỏ dấu tiếng Việt thay vì xoá luôn ký tự: "Một video" -> "mot video".
export function removeVietnameseTones(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function deriveSlug(context: string): string {
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const slug = removeVietnameseTones(context)
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .split('-')
    .filter(Boolean)
    .slice(0, 8)
    .join('-');
  return `${today}-${slug}`;
}
