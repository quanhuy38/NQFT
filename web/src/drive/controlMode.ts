import { useSyncExternalStore } from 'react';

/**
 * Cách lái trên màn hình tay cầm (giao thức v8):
 *   joystick = cần analog 360°: gửi ĐỘ KÉO ở byte 1 (y) và byte 2 (x) của gói CONTROL, -100..100.
 *   dpad     = 4 NÚT LÊN / XUỐNG / TRÁI / PHẢI: gửi ở byte 5 (bit 0..3), x = y = 0.
 *              Trên web là ButtonBit.Up..Right (bit 8..11); trên xe là WUD_BIT_UP..WUD_BIT_RIGHT.
 */
export type ControlMode = 'joystick' | 'dpad';

export const CONTROL_MODE_STORAGE_KEY = '@nqft/control-mode';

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
