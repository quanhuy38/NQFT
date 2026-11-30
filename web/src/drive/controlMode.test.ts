import { describe, expect, it } from 'vitest';
import { mapDrive } from '../control/mapInput';
import { encodeControl } from '../protocol/packet';
import { ButtonBit } from '../protocol/constants';
import { createDefaultDriveProfile } from './driveModel';

const std = createDefaultDriveProfile('a', 'A');

/** Bấm D-pad (chế độ thường) -> 6 byte CONTROL thật sự gửi đi: [seq, y, x, flags, speedPwm, dpad]. */
const bytes = (buttons: number) =>
  [...encodeControl(1, mapDrive(std, 'medium', { joystick: { x: 0, y: 0 }, rotate: 0, buttons }, undefined, false))];

describe('D-pad = 4 nút ở byte 5', () => {
  it('mỗi nút 1 bit: LÊN 1, XUỐNG 2, TRÁI 4, PHẢI 8; x = y = 0', () => {
    expect(bytes(ButtonBit.Up)).toEqual([1, 0, 0, 0, 0, 0b0001]);
    expect(bytes(ButtonBit.Down)).toEqual([1, 0, 0, 0, 0, 0b0010]);
    expect(bytes(ButtonBit.Left)).toEqual([1, 0, 0, 0, 0, 0b0100]);
    expect(bytes(ButtonBit.Right)).toEqual([1, 0, 0, 0, 0, 0b1000]);
  });

  it('giữ nhiều nút cùng lúc, kèm nút thường ở byte 3', () => {
    expect(bytes(ButtonBit.Up | ButtonBit.Right | ButtonBit.Cross)).toEqual([1, 0, 0, 0x20, 0, 0b1001]);
  });
});
