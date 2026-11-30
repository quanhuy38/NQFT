import { levelPwm, normalizeJoystick, type DriveProfile, type SpeedLevel, type Vec } from '../drive/driveModel';
import { BUTTON_MASK, ButtonBit, DPAD_MASK, DPAD_SHIFT } from '../protocol/constants';
import type { ControlInput } from '../protocol/packet';

/** Trạng thái điều khiển trên UI (joystick, nút xoay, các nút đang giữ). */
export interface DriveInput {
  /** Joystick đã chuẩn hóa: -1..1, y dương = tiến. */
  joystick: Vec;
  /** Nút QUẸO TRÁI/PHẢI (chỉ có khi bánh omni/mecanum): -1, 0, 1. */
  rotate: number;
  /** Bitmask ButtonBit: mỗi bit = 1 nút đang giữ (bit 0..5 = nút, bit 8..11 = D-pad). */
  buttons: number;
}

const round = (v: number) => {
  const r = Math.round(v);
  return r === 0 ? 0 : r; // tránh -0
};

/** Xe đang kết nối hỗ trợ gì (đọc từ telemetry). */
export interface CarSpeedCaps {
  /** Xe hiểu byte speedPwm (firmware từ 0.3.0). */
  speedPwm: boolean;
  /** Trong code xe chưa khai báo chân PWM -> không có mức tốc độ, chạy 255. */
  noPwmPin: boolean;
}
/** Chưa biết (chưa có telemetry) -> coi như xe cũ. */
export const UNKNOWN_CAR: CarSpeedCaps = { speedPwm: false, noPwmPin: false };

/**
 * Chuyển joystick / D-pad / nút + mức tốc độ thành gói CONTROL (v8).
 * - Joystick gửi ĐỘ KÉO: x, y = -100..100 tỉ lệ với khoảng kéo (vùng chết 6 % ở giữa).
 *   Oy (y) dương = tiến; Ox (x) dương = phải (standard: rẽ; omni/mecanum: đi ngang).
 * - D-pad là 4 NÚT, gửi ở byte 5 (dpad, bit 0..3 = LÊN, XUỐNG, TRÁI, PHẢI); không đụng tới x, y.
 * - flags = các nút đang giữ (bit 0..5) + nút quẹo trái/phải (bit 6/7, chỉ omni/mecanum).
 * - speedLevels = false (chế độ thường): không có mức tốc độ, byte 4 = 0; xe tự quyết nhanh chậm.
 * - speedLevels = true (chế độ TEST):
 *     xe mới: speedPwm = PWM của mức (Chậm 140 / Vừa 200 / Nhanh 255, chặn bởi "Giới hạn tốc độ tối đa");
 *     xe cũ (chưa hiểu speedPwm): quy PWM ra % rồi nhân vào x, y;
 *     xe chưa khai báo chân PWM: bỏ mức tốc độ, chạy 255.
 */
export function mapDrive(
  profile: DriveProfile,
  level: SpeedLevel,
  input: DriveInput,
  car: CarSpeedCaps = UNKNOWN_CAR,
  speedLevels = true,
): ControlInput {
  const j = normalizeJoystick(input.joystick.x, input.joystick.y);
  const standard = profile.wheelType === 'standard';
  let flags = input.buttons & BUTTON_MASK;
  if (!standard && input.rotate < 0) flags |= ButtonBit.TurnLeft;
  if (!standard && input.rotate > 0) flags |= ButtonBit.TurnRight;
  const dpad = (input.buttons & DPAD_MASK) >> DPAD_SHIFT;
  if (!speedLevels) return { y: round(j.y * 100), x: round(j.x * 100), flags, dpad };
  const pwm = Math.min(levelPwm(level, car.noPwmPin), profile.maxLimit);
  if (car.speedPwm) return { y: round(j.y * 100), x: round(j.x * 100), flags, dpad, speedPwm: pwm };
  const k = (pwm / 255) * 100;
  return { y: round(j.y * k), x: round(j.x * k), flags, dpad };
}
