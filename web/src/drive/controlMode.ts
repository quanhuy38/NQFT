import { useSyncExternalStore } from 'react';
import type { Vec } from './driveModel';

/**
 * Cách lái trên màn hình tay cầm:
 *   joystick = cần analog 360° (web tự chia thành 4 / 8 hướng)
 *   dpad     = 4 nút LÊN / XUỐNG / TRÁI / PHẢI
 * Cả hai gửi CÙNG một kiểu dữ liệu: byte 1 (y) và byte 2 (x) của gói CONTROL, mỗi byte 0 hoặc ±100.
 * Xe không cần biết đang dùng cách nào -> không đổi giao thức, không đổi firmware.
 */
export type ControlMode = 'joystick' | 'dpad';

export const CONTROL_MODE_STORAGE_KEY = '@nqft/control-mode';

export const DPAD = { Up: 1 << 0, Down: 1 << 1, Left: 1 << 2, Right: 1 << 3 } as const;

/**
 * Nút D-pad đang giữ (bitmask DPAD) -> vector giống joystick kéo hết cỡ.
 * Giữ 2 nút ngược nhau (LÊN + XUỐNG) thì trục đó = 0.
 * Giữ 2 nút vuông góc (LÊN + PHẢI): Omni / Mecanum đi chéo; Standard đi theo trục dọc (không có chéo).
 */
export function dpadVector(mask: number): Vec {
  const x = (mask & DPAD.Right ? 1 : 0) - (mask & DPAD.Left ? 1 : 0);
  const y = (mask & DPAD.Up ? 1 : 0) - (mask & DPAD.Down ? 1 : 0);
  return { x, y };
}

function load(): ControlMode {
  try {
    return localStorage.getItem(CONTROL_MODE_STORAGE_KEY) === 'dpad' ? 'dpad' : 'joystick';
  } catch {
    return 'joystick';
  }
}

let mode: ControlMode | null = null;
const listeners = new Set<() => void>();

export function getControlMode(): ControlMode {
  if (mode === null) mode = load();
  return mode;
}

export function setControlMode(next: ControlMode): void {
  if (next === getControlMode()) return;
  mode = next;
  try {
    localStorage.setItem(CONTROL_MODE_STORAGE_KEY, next);
  } catch {
    /* chế độ riêng tư: chỉ nhớ trong phiên */
  }
  listeners.forEach((cb) => cb());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useControlMode(): [ControlMode, (m: ControlMode) => void] {
  return [useSyncExternalStore(subscribe, getControlMode), setControlMode];
}
