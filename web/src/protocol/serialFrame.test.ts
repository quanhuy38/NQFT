import { describe, expect, it } from 'vitest';
import { decodeHello, encodeFrame, FrameParser, FrameType } from './serialFrame';

describe('serialFrame', () => {
  it('encodeFrame: A5 type len payload ck(xor)', () => {
    expect([...encodeFrame(FrameType.Control, Uint8Array.of(1, 100, 0, 0x20, 200))]).toEqual([
      0xa5, 0x01, 5, 1, 100, 0, 0x20, 200, 0x01 ^ 5 ^ 1 ^ 100 ^ 0 ^ 0x20 ^ 200,
    ]);
    expect([...encodeFrame(FrameType.ConfigRead)]).toEqual([0xa5, 0x04, 0, 0x04]);
  });

  it('FrameParser ghép frame bị cắt vụn và bỏ rác / sai checksum', () => {
    const p = new FrameParser();
    const a = encodeFrame(FrameType.Telemetry, Uint8Array.of(0x10, 0x27, 0x04, 7));
    const bad = encodeFrame(FrameType.Telemetry, Uint8Array.of(1, 2, 3, 4));
    bad[bad.length - 1] ^= 0xff;
    const stream = Uint8Array.from([0x00, 0x13, ...bad, ...a, 0xa5]);
    const got = [...p.push(stream.subarray(0, 5)), ...p.push(stream.subarray(5, 11)), ...p.push(stream.subarray(11))];
    expect(got).toHaveLength(1);
    expect(got[0].type).toBe(FrameType.Telemetry);
    expect([...got[0].payload]).toEqual([0x10, 0x27, 0x04, 7]);
    // 0xA5 thừa ở cuối đang chờ, frame sau vẫn đọc được
    expect(p.push(encodeFrame(FrameType.Hello, Uint8Array.of(6, 3)))).toHaveLength(1);
  });

  it('0xA5 nằm trong payload không làm lệch khung', () => {
    const p = new FrameParser();
    const f = encodeFrame(FrameType.Config, Uint8Array.of(2, 0xa5, 0xa5, 100, 100, 0, 0, 100, 0, 0, 0, 0));
    expect(p.push(f).map((x) => x.payload.length)).toEqual([12]);
  });

  it('decodeHello: phiên bản, caps, tên', () => {
    const payload = Uint8Array.from([6, 3, ...new TextEncoder().encode('RC-Car-AB12')]);
    expect(decodeHello(payload)).toEqual({ protocolVersion: 6, hasConfig: true, hasTest: true, name: 'RC-Car-AB12' });
    expect(decodeHello(Uint8Array.of(6))).toBeNull();
  });
});
