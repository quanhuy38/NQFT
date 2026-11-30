import { describe, expect, it } from 'vitest';
import { createDefaultDriveProfile, setDriveWheelType } from '../drive/driveModel';
import { ButtonBit } from '../protocol/constants';
import { ControlLoop } from './ControlLoop';
import { carWheelPwm } from './wheelOutput';
import type { Transport } from '../transport/Transport';

const std = createDefaultDriveProfile('a', 'A');
const mec = setDriveWheelType(std, 'mecanum');

describe('carWheelPwm (PWM thực tế, tính như firmware)', () => {
  it('đứng yên = 0; tiến hết cỡ = speedPwm của mức', () => {
    expect(carWheelPwm(std, { x: 0, y: 0, flags: 0, speedPwm: 200 })).toEqual({ fl: 0, fr: 0, rl: 0, rr: 0 });
    expect(carWheelPwm(std, { x: 0, y: 100, flags: 0, speedPwm: 200 })).toEqual({ fl: 200, fr: 200, rl: 200, rr: 200 });
  });

  it('đang tăng tốc mềm: PWM theo đúng giá trị đang gửi', () => {
    expect(carWheelPwm(std, { x: 0, y: 50, flags: 0, speedPwm: 200 }).fl).toBe(100);
    // 10 % × 200 = 20 < PWM tối thiểu 35 -> nâng lên 35
    expect(carWheelPwm(std, { x: 0, y: 10, flags: 0, speedPwm: 200 }).fl).toBe(35);
  });

  it('bù công suất và đảo chiều từng bánh', () => {
    const p = { ...std, motors: { ...std.motors, fl: { inverted: false, compensation: 90 }, fr: { inverted: true, compensation: 100 } } };
    expect(carWheelPwm(p, { x: 0, y: 100, flags: 0, speedPwm: 255 })).toEqual({ fl: 229, fr: -255, rl: 255, rr: 255 });
  });

  it('xe cũ (không có speedPwm) chạy theo 255', () => {
    expect(carWheelPwm(std, { x: 0, y: 78, flags: 0 }).fl).toBe(198);
  });

  it('mecanum chéo + nút quẹo: chia đều khi vượt 100', () => {
    expect(carWheelPwm(mec, { x: 100, y: 100, flags: 0, speedPwm: 200 })).toEqual({ fl: 200, fr: 0, rl: 0, rr: 200 });
    expect(carWheelPwm(mec, { x: 0, y: 100, flags: ButtonBit.TurnRight, speedPwm: 200 })).toEqual({ fl: 200, fr: 0, rl: 200, rr: 0 });
  });

  it('xe chưa có chân PWM: bánh chạy = 255', () => {
    expect(carWheelPwm(std, { x: 0, y: 30, flags: 0, speedPwm: 255 }, true).fl).toBe(255);
  });
});

describe('ControlLoop công bố lệnh đang gửi', () => {
  it('getOutput đổi theo tăng tốc mềm và báo cho subscriber', () => {
    const loop = new ControlLoop({} as Transport);
    let calls = 0;
    loop.subscribe(() => calls++);
    loop.setSoftAccel(200);
    loop.setInput({ y: 100 });
    const first = loop.nextOutput(1000);
    expect(first.y).toBeLessThan(100);
    expect(loop.getOutput()).toBe(first);
    expect(calls).toBe(1);
    loop.resetInput();
    expect(loop.getOutput().y).toBe(0);
    expect(calls).toBe(2);
  });
});
