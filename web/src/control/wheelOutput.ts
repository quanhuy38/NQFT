import { WHEEL_IDS, type DriveProfile, type WheelId } from '../drive/driveModel';
import { ButtonBit } from '../protocol/constants';
import type { ControlInput } from '../protocol/packet';

/** turnSpeed gửi xuống xe trong ô CONFIG (control/carConfig.ts). */
const TURN_SPEED = 100;

const clamp100 = (v: number) => Math.max(-100, Math.min(100, Math.trunc(v)));

/**
 * PWM thực tế từng động cơ nhận, tính từ ĐÚNG gói CONTROL đang gửi (đã qua tăng tốc mềm),
 * theo công thức tham chiếu (sketch firmware/rc_car_hc05 dùng đúng công thức này; thư viện
 * WUD_Tournaments từ 0.5.0 chỉ nhận dữ liệu, code lái xe do người dùng tự viết nên có thể khác):
 *   drive()  -> trộn x, y, xoay theo ma trận, chia đều nếu vượt 100
 *   PWM      -> duty = |tốc độ| × speedPwm × bù / 10000, nâng lên PWM tối thiểu, đảo chiều.
 * Xe cũ (gói 4 byte, không có speedPwm) chạy với PWM tối đa 255.
 * Xe chưa khai báo chân PWM chỉ bật/tắt động cơ -> bánh nào chạy là 255.
 */
export function carWheelPwm(profile: DriveProfile, input: ControlInput, noPwmPin = false): Record<WheelId, number> {
  const standard = profile.wheelType === 'standard';
  const x = clamp100(input.x);
  const y = clamp100(input.y);
  let turn = 0;
  if (!standard && input.flags & ButtonBit.TurnRight) turn += TURN_SPEED;
  if (!standard && input.flags & ButtonBit.TurnLeft) turn -= TURN_SPEED;
  const side = standard ? 0 : x;
  const rot = standard ? x + turn : turn;
  const { matrix } = profile;
  const v = WHEEL_IDS.map((w) => matrix.fwd[w] * y + matrix.side[w] * side + matrix.turn[w] * rot);
  const peak = Math.max(...v.map(Math.abs));
  const speeds = peak > 100 ? v.map((s) => Math.trunc((s * 100) / peak)) : v;
  const maxPwm = input.speedPwm ?? 255;

  return Object.fromEntries(
    WHEEL_IDS.map((w, i) => {
      const m = profile.motors[w];
      const s = m.inverted ? -speeds[i] : speeds[i];
      if (s === 0) return [w, 0];
      let duty = noPwmPin ? 255 : Math.trunc((Math.abs(s) * maxPwm * m.compensation) / 10000);
      if (duty > 0 && duty < profile.minPwm) duty = profile.minPwm;
      duty = Math.min(255, duty);
      return [w, duty === 0 ? 0 : Math.sign(s) * duty];
    }),
  ) as Record<WheelId, number>;
}
