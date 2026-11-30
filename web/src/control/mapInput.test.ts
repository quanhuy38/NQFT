import { describe, expect, it } from 'vitest';
import { createDefaultDriveProfile, setDriveWheelType } from '../drive/driveModel';
import { ButtonBit } from '../protocol/constants';
import { mapDrive, type DriveInput } from './mapInput';

const standard = createDefaultDriveProfile('a', 'A'); // maxLimit 255
const newCar = { speedPwm: true, noPwmPin: false };
const omni = setDriveWheelType(standard, 'omni');
const idle: DriveInput = { joystick: { x: 0, y: 0 }, rotate: 0, buttons: 0 };
const joy = (x: number, y: number): DriveInput => ({ ...idle, joystick: { x, y } });

describe('mapDrive — chế độ thường (không có mức tốc độ)', () => {
  it('đứng yên khi không chạm; không có speedPwm, dpad = 0', () => {
    expect(mapDrive(standard, 'medium', idle, newCar, false)).toEqual({ y: 0, x: 0, flags: 0, dpad: 0 });
  });

  it('joystick gửi ĐỘ KÉO -100..100, kéo càng xa số càng lớn', () => {
    expect(mapDrive(standard, 'medium', joy(0, 1), newCar, false)).toMatchObject({ y: 100, x: 0 });
    expect(mapDrive(standard, 'medium', joy(0, -1), newCar, false).y).toBe(-100);
    const half = mapDrive(standard, 'medium', joy(0, 0.53), newCar, false).y; // (0,53 − 0,06) / 0,94 = 50 %
    expect(half).toBe(50);
    expect(mapDrive(standard, 'medium', joy(0.25, 0), newCar, false).x).toBeLessThan(25);
  });

  it('kéo chéo gửi cả x lẫn y (cả Standard), kẹp trong hình tròn', () => {
    const r = mapDrive(standard, 'medium', joy(1, 1), newCar, false);
    expect(r.x).toBe(71);
    expect(r.y).toBe(71);
    expect(mapDrive(omni, 'medium', joy(-0.5, 0.5), newCar, false)).toMatchObject({ x: -49, y: 49 });
  });

  it('vùng chết 6 % ở giữa joystick', () => {
    expect(mapDrive(standard, 'fast', joy(0.05, 0), newCar, false).x).toBe(0);
  });

  it('không bị "Giới hạn tốc độ tối đa" hay mức tốc độ ảnh hưởng', () => {
    expect(mapDrive({ ...standard, maxLimit: 120 }, 'slow', joy(0, 1), newCar, false)).toEqual({ y: 100, x: 0, flags: 0, dpad: 0 });
  });
});

describe('mapDrive — chế độ TEST (có mức tốc độ)', () => {
  it('xe mới: x, y theo độ kéo, speedPwm = PWM của mức', () => {
    expect(mapDrive(standard, 'slow', joy(0, 1), newCar)).toEqual({ y: 100, x: 0, flags: 0, dpad: 0, speedPwm: 140 });
    expect(mapDrive(standard, 'medium', joy(0, 1), newCar).speedPwm).toBe(200);
    expect(mapDrive(standard, 'fast', joy(0, 0.53), newCar)).toMatchObject({ y: 50, speedPwm: 255 });
  });

  it('xe cũ: PWM của mức quy ra % nhân vào độ kéo (Vừa → 78 % khi kéo hết)', () => {
    expect(mapDrive(standard, 'medium', joy(0, 1))).toEqual({ y: 78, x: 0, flags: 0, dpad: 0 });
    expect(mapDrive(standard, 'slow', joy(0, 1)).y).toBe(55);
  });

  it('xe chưa có chân PWM: luôn 255; Giới hạn tốc độ tối đa chặn PWM của mức', () => {
    expect(mapDrive(standard, 'slow', joy(0, 1), { speedPwm: true, noPwmPin: true }).speedPwm).toBe(255);
    expect(mapDrive({ ...standard, maxLimit: 180 }, 'fast', joy(0, 1), newCar).speedPwm).toBe(180);
  });
});

describe('mapDrive — nút', () => {
  it('standard: nút quẹo không gửi bit', () => {
    expect(mapDrive(standard, 'fast', { ...joy(-1, 0), rotate: 1 }).flags).toBe(0);
  });

  it('omni: quẹo trái → bit 6 (0x40), quẹo phải → bit 7 (0x80)', () => {
    expect(mapDrive(omni, 'fast', { ...idle, rotate: -1 }).flags).toBe(ButtonBit.TurnLeft);
    expect(mapDrive(omni, 'fast', { ...idle, rotate: 1 }).flags).toBe(0x80);
    expect(mapDrive(omni, 'fast', { ...idle, rotate: 1, buttons: ButtonBit.Cross }).flags).toBe(0xa0);
  });

  it('mỗi nút 1 bit: CROSS → 0x20, TRIANGLE + FUNC 1 cùng lúc → 0x11', () => {
    expect(mapDrive(standard, 'medium', { ...idle, buttons: ButtonBit.Cross }).flags).toBe(0x20);
    expect(mapDrive(standard, 'medium', { ...idle, buttons: ButtonBit.Triangle | ButtonBit.Func1 }).flags).toBe(0x11);
  });

  it('nút bấm tay chỉ được bit 0..5 ở flags; D-pad (bit 8..11) sang dpad', () => {
    expect(mapDrive(standard, 'medium', { ...idle, buttons: 0xff }).flags).toBe(0x3f);
    expect(mapDrive(standard, 'medium', { ...idle, buttons: ButtonBit.Down | ButtonBit.Left })).toMatchObject({ flags: 0, dpad: 0b0110 });
  });
});
