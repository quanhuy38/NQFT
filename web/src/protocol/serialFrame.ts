// Đóng khung gói lệnh để đi qua cổng serial (Bluetooth Classic SPP: HC-05, JDY-33...).
// Đồng bộ với firmware/WUD_Tournaments/src/WUD_SerialLink.h và docs/protocol.md (mục Bluetooth Classic).
//
// Frame: [0xA5] [type] [len] [payload × len] [ck]
//   ck = type XOR len XOR từng byte payload.
// Payload giữ nguyên định dạng các gói BLE (CONTROL, TELEMETRY, CONFIG, TEST).

export const FRAME_START = 0xa5;
export const FRAME_MAX_PAYLOAD = 32;

export const FrameType = {
  /** app → xe: gói CONTROL 4/5 byte. */
  Control: 0x01,
  /** xe → app: gói TELEMETRY 4 byte. */
  Telemetry: 0x02,
  /** app → xe: ghi CONFIG; xe → app: trả CONFIG hiện tại (sau CONFIG_READ). */
  Config: 0x03,
  /** app → xe: xin CONFIG (payload rỗng). */
  ConfigRead: 0x04,
  /** app → xe: gói TEST 2 byte. */
  Test: 0x05,
  /** app → xe: chào (rỗng); xe → app: [phiên bản giao thức, caps, tên ASCII...]. */
  Hello: 0x06,
} as const;
export type FrameTypeValue = (typeof FrameType)[keyof typeof FrameType];
const KNOWN_TYPES = new Set<number>(Object.values(FrameType));

/** Bit trong byte caps của HELLO trả về. */
export const HelloCaps = {
  Config: 1 << 0,
  Test: 1 << 1,
} as const;

export interface Frame {
  type: number;
  payload: Uint8Array;
}

export function encodeFrame(type: number, payload: Uint8Array = new Uint8Array()): Uint8Array<ArrayBuffer> {
  if (payload.length > FRAME_MAX_PAYLOAD) throw new Error(`Payload quá dài (${payload.length} byte)`);
  const out = new Uint8Array(new ArrayBuffer(payload.length + 4));
  out[0] = FRAME_START;
  out[1] = type;
  out[2] = payload.length;
  let ck = type ^ payload.length;
  payload.forEach((b, i) => {
    out[3 + i] = b;
    ck ^= b;
  });
  out[3 + payload.length] = ck & 0xff;
  return out;
}

/**
 * Ghép byte nhận được (có thể bị cắt vụn bất kỳ đâu) thành frame.
 * Byte rác / sai checksum bị bỏ qua, tự bắt lại ở 0xA5 kế tiếp.
 */
export class FrameParser {
  private buf: number[] = [];

  push(chunk: Uint8Array): Frame[] {
    for (const b of chunk) this.buf.push(b);
    const frames: Frame[] = [];
    for (;;) {
      const start = this.buf.indexOf(FRAME_START);
      if (start < 0) {
        this.buf = [];
        break;
      }
      if (start > 0) this.buf.splice(0, start);
      if (this.buf.length >= 2 && !KNOWN_TYPES.has(this.buf[1])) {
        this.buf.shift(); // type lạ -> 0xA5 này là rác, đừng chờ theo len của nó
        continue;
      }
      if (this.buf.length < 3) break;
      const len = this.buf[2];
      if (len > FRAME_MAX_PAYLOAD) {
        this.buf.shift(); // len vô lý -> 0xA5 này là rác
        continue;
      }
      if (this.buf.length < len + 4) break;
      const type = this.buf[1];
      const payload = this.buf.slice(3, 3 + len);
      const ck = payload.reduce((a, b) => a ^ b, type ^ len) & 0xff;
      if (ck !== this.buf[3 + len]) {
        this.buf.shift();
        continue;
      }
      this.buf.splice(0, len + 4);
      frames.push({ type, payload: Uint8Array.from(payload) });
    }
    return frames;
  }
}

export interface HelloInfo {
  protocolVersion: number;
  hasConfig: boolean;
  hasTest: boolean;
  name: string | null;
}

export function decodeHello(payload: Uint8Array): HelloInfo | null {
  if (payload.length < 2) return null;
  const name = new TextDecoder().decode(payload.subarray(2)).replace(/\0+$/, '').trim();
  return {
    protocolVersion: payload[0],
    hasConfig: (payload[1] & HelloCaps.Config) !== 0,
    hasTest: (payload[1] & HelloCaps.Test) !== 0,
    name: name || null,
  };
}
