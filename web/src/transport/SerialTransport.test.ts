import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeControl } from '../protocol/packet';
import { encodeFrame, FrameParser, FrameType } from '../protocol/serialFrame';
import { CLASSIC_AVAILABLE, LinkTransport, loadLinkKind } from './LinkTransport';
import { SerialTransport } from './SerialTransport';
import type { Transport } from './Transport';

const CONFIG = Uint8Array.of(2, 90, 100, 100, 100, 35, 1, 100, 0, 0, 0, 0);

/** Cổng serial giả: "xe" trả lời HELLO và CONFIG_READ, ghi lại mọi frame nhận được. */
function fakePort(opts: { answerHello?: boolean } = {}) {
  const received: { type: number; payload: number[] }[] = [];
  let push: (b: Uint8Array) => void = () => {};
  const parser = new FrameParser();
  const readable = new ReadableStream<Uint8Array>({
    start(c) {
      push = (b) => c.enqueue(b);
    },
  });
  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      for (const f of parser.push(chunk)) {
        received.push({ type: f.type, payload: [...f.payload] });
        if (f.type === FrameType.Hello && opts.answerHello !== false) {
          push(encodeFrame(FrameType.Hello, Uint8Array.from([6, 3, ...new TextEncoder().encode('HC05-CAR')])));
        }
        if (f.type === FrameType.ConfigRead) push(encodeFrame(FrameType.Config, CONFIG));
      }
    },
  });
  const port = {
    readable: null as ReadableStream<Uint8Array> | null,
    writable: null as WritableStream<Uint8Array> | null,
    open: vi.fn(async () => {
      port.readable = readable;
      port.writable = writable;
    }),
    close: vi.fn(async () => {}),
    getInfo: () => ({}),
  };
  return { port, received, push: (b: Uint8Array) => push(b) };
}

function stubSerial(port: unknown) {
  vi.stubGlobal('navigator', { serial: { requestPort: vi.fn(async () => port), getPorts: async () => [] } });
}

afterEach(() => vi.unstubAllGlobals());

describe('SerialTransport (Bluetooth Classic)', () => {
  it('kết nối: chào HELLO, lấy tên + caps, gửi CONTROL trong frame, đọc CONFIG', async () => {
    const fake = fakePort();
    stubSerial(fake.port);
    const t = new SerialTransport();
    await t.connect();
    expect(t.getStatus()).toMatchObject({ state: 'connected', deviceName: 'HC05-CAR' });
    expect(t.hasConfig()).toBe(true);
    expect(t.hasTest()).toBe(true);

    expect(t.send(encodeControl(7, { x: 0, y: 100, flags: 0x20, speedPwm: 200 }))).toBe(true);
    const cfg = await t.readConfig();
    expect(cfg).toMatchObject({ trim: [90, 100, 100, 100], minPwm: 35, invertMask: 1 });
    expect(fake.received.find((f) => f.type === FrameType.Control)?.payload).toEqual([7, 100, 0, 0x20, 200, 0]);

    const telem: number[] = [];
    t.onTelemetry((x) => telem.push(x.lastSeq));
    fake.push(encodeFrame(FrameType.Telemetry, Uint8Array.of(0, 0, 4, 7)));
    await new Promise((r) => setTimeout(r, 10));
    expect(telem).toEqual([7]);

    t.disconnect();
    await new Promise((r) => setTimeout(r, 10));
    expect(t.getStatus().state).toBe('disconnected');
    expect(fake.port.close).toHaveBeenCalled();
  });

  it('xe không trả lời HELLO: vẫn lái được, tắt CONFIG / TEST', async () => {
    const fake = fakePort({ answerHello: false });
    stubSerial(fake.port);
    const t = new SerialTransport();
    await t.connect();
    expect(t.getStatus()).toMatchObject({ state: 'connected', deviceName: 'Bluetooth Classic' });
    expect(t.hasConfig()).toBe(false);
    expect(t.sendTest(0, 40)).toBe(false);
    t.disconnect();
  }, 5000);

  it('trình duyệt không có Web Serial -> báo unsupported', async () => {
    vi.stubGlobal('navigator', {});
    const t = new SerialTransport();
    await t.connect();
    expect(t.getStatus().errorCode).toBe('unsupported');
  });
});

describe('LinkTransport', () => {
  it('chuyển BLE <-> Classic: ngắt kết nối cũ, chỉ phát trạng thái của loại đang chọn', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
    const make = (state: 'connected' | 'disconnected') => {
      const listeners = new Set<(s: unknown) => void>();
      return {
        state,
        disconnect: vi.fn(),
        getStatus: () => ({ state, deviceName: null, error: null, errorCode: null }),
        onStatusChange: (cb: (s: unknown) => void) => (listeners.add(cb), () => listeners.delete(cb)),
        onTelemetry: () => () => {},
        emit: (s: unknown) => listeners.forEach((cb) => cb(s)),
      };
    };
    const ble = make('connected');
    const classic = make('disconnected');
    const link = new LinkTransport({ ble: ble as unknown as Transport, classic: classic as unknown as Transport }, 'ble');
    const seen: unknown[] = [];
    link.onStatusChange((s) => seen.push(s));

    classic.emit('classic-event'); // chưa chọn classic -> bỏ qua
    expect(seen).toEqual([]);
    link.setKind('classic');
    if (!CLASSIC_AVAILABLE) {
      // Đang phát triển: không cho chuyển, không ngắt BLE đang kết nối
      expect(link.getKind()).toBe('ble');
      expect(ble.disconnect).not.toHaveBeenCalled();
      expect(localStorage.setItem).not.toHaveBeenCalled();
      return;
    }
    expect(ble.disconnect).toHaveBeenCalled();
    expect(link.getKind()).toBe('classic');
    expect(link.getStatus().state).toBe('disconnected');
    expect(localStorage.setItem).toHaveBeenCalledWith('@nqft/link-kind', 'classic');
  });

  it('loadLinkKind đọc đúng chế độ classic đã lưu khi CLASSIC_AVAILABLE = true', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'classic', setItem: vi.fn() });
    expect(loadLinkKind()).toBe(CLASSIC_AVAILABLE ? 'classic' : 'ble');
  });
});
