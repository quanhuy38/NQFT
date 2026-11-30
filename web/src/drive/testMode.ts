import { useSyncExternalStore } from 'react';

/**
 * Chế độ TEST: mở bằng mã, có đủ mọi tính năng như ban đầu
 * (mức Chậm / Vừa / Nhanh gửi trong gói CONTROL, công tắc Đảo chiều từng động cơ, trang Tốc độ).
 * Chế độ thường: lược bớt các tính năng đó; gói CONTROL không mang byte tốc độ.
 *
 * Mã chỉ để tránh bấm nhầm, KHÔNG phải bảo mật (ai xem mã nguồn web cũng thấy).
 * Chỉ nhớ trong phiên: tải lại trang là về chế độ thường.
 */
export const TEST_MODE_CODE = 'WATTUP';

let enabled = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (next === enabled) return;
  enabled = next;
  listeners.forEach((cb) => cb());
}

export function isTestMode(): boolean {
  return enabled;
}

/** Nhập mã: đúng (không phân biệt hoa thường, bỏ khoảng trắng) -> bật chế độ TEST, trả true. */
export function unlockTestMode(code: string): boolean {
  const ok = code.trim().toUpperCase() === TEST_MODE_CODE;
  if (ok) set(true);
  return ok;
}

export function exitTestMode(): void {
  set(false);
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useTestMode(): boolean {
  return useSyncExternalStore(subscribe, isTestMode);
}
