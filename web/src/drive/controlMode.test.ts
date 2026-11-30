import { describe, expect, it } from 'vitest';
import { mapDrive } from '../control/mapInput';
import { encodeControl } from '../protocol/packet';
import { DPAD, dpadVector } from './controlMode';
import { createDefaultDriveProfile, setDriveWheelType } from './driveModel';

const std = createDefaultDriveProfile('a', 'A');
const mec = setDriveWheelType(std, 'mecanum');
const NEW_CAR = { speedPwm: true, noPwmPin: false };

/** Bấm D-pad -> 5 byte CONTROL thật sự gửi đi: [seq, y, x, flags, speedPwm]. */
const bytes = (profile: typeof std, mask: number) =>
  [...encodeControl(1, mapDrive(profile, 'medium', { joystick: dpadVector(mask), rotate: 0, buttons: 0 }, NEW_CAR))].map(
    (b) => (b > 127 && b !== 200 ? b - 256 : b),
  );

describe('D-pad', () => {
  it('dpadVector: 4 nút, nút ngược nhau triệt tiêu', () => {
    expect(dpadVector(0)).toEqual({ x: 0, y: 0 });
    expect(dpadVector(DPAD.Up)).toEqual({ x: 0, y: 1 });
    expect(dpadVector(DPAD.Left)).toEqual({ x: -1, y: 0 });
    expect(dpadVector(DPAD.Up | DPAD.Down)).toEqual({ x: 0, y: 0 });
    expect(dpadVector(DPAD.Up | DPAD.Right)).toEqual({ x: 1, y: 1 });
  });

  it('gửi vào byte y (1) và x (2) của CONTROL, flags (3) không đổi', () => {
    expect(bytes(std, DPAD.Up)).toEqual([1, 100, 0, 0, 200]);
    expect(bytes(std, DPAD.Down)).toEqual([1, -100, 0, 0, 200]);
    expect(bytes(std, DPAD.Right)).toEqual([1, 0, 100, 0, 200]);
    expect(bytes(std, DPAD.Left)).toEqual([1, 0, -100, 0, 200]);
  });

  it('2 nút: Mecanum đi chéo, Standard ưu tiên trục dọc', () => {
    expect(bytes(mec, DPAD.Up | DPAD.Right)).toEqual([1, 100, 100, 0, 200]);
    expect(bytes(std, DPAD.Up | DPAD.Right)).toEqual([1, 100, 0, 0, 200]);
  });
});
