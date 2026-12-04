import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BLE_UART_CHAR_UUID,
  BLE_UART_SERVICE_UUID,
  BLE_UART_WRITE_CHAR_UUID,
  SERVICE_UUID,
} from '../protocol/constants';
import { encodeControl } from '../protocol/packet';
import { encodeFrame, FrameParser, FrameType } from '../protocol/serialFrame';
import { BleTransport } from './BleTransport';

const CONFIG_BYTES = Uint8Array.of(2, 92, 100, 100, 100, 30, 1, 100, 0, 0, 0, 0);

interface FakeUartOpts {
  name?: string;
  answerHello?: boolean;
  splitTxChar?: boolean;
  helloName?: string;
}

/** Thiết bị BLE giả lập mạch MKE-M15 (JDY-33): service 0xFFE0, characteristic 0xFFE1 (và tùy chọn 0xFFE2). */
function fakeMkeM15Device(opts: FakeUartOpts = {}) {
  const parser = new FrameParser();
  const received: { type: number; payload: number[] }[] = [];
  const rawChunks: number[][] = [];
  const notifyListeners = new Set<(ev: Event) => void>();
  const disconnectListeners = new Set<() => void>();

  const emitNotify = (bytes: Uint8Array) => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ev = { target: { value: view } } as unknown as Event;
    notifyListeners.forEach((cb) => cb(ev));
  };

  const handleWrite = (buf: BufferSource) => {
    const bytes =
      buf instanceof ArrayBuffer
        ? new Uint8Array(buf)
        : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    rawChunks.push([...bytes]);
    for (const f of parser.push(bytes)) {
      received.push({ type: f.type, payload: [...f.payload] });
      if (f.type === FrameType.Hello && opts.answerHello !== false) {
        const carName = opts.helloName ?? 'RC-Car-UNO1';
        emitNotify(encodeFrame(FrameType.Hello, Uint8Array.from([8, 3, ...new TextEncoder().encode(carName)])));
      }
      if (f.type === FrameType.ConfigRead) {
        emitNotify(encodeFrame(FrameType.Config, CONFIG_BYTES));
      }
    }
  };

  const rxChar = {
    properties: opts.splitTxChar
      ? { notify: true, write: false, writeWithoutResponse: false }
      : { notify: true, write: true, writeWithoutResponse: true },
    startNotifications: vi.fn(async () => {}),
    addEventListener: vi.fn((ev: string, cb: (e: Event) => void) => {
      if (ev === 'characteristicvaluechanged') notifyListeners.add(cb);
    }),
    removeEventListener: vi.fn((ev: string, cb: (e: Event) => void) => {
      if (ev === 'characteristicvaluechanged') notifyListeners.delete(cb);
    }),
    writeValueWithoutResponse: vi.fn(async (buf: BufferSource) => handleWrite(buf)),
    writeValueWithResponse: vi.fn(async (buf: BufferSource) => handleWrite(buf)),
    writeValue: vi.fn(async (buf: BufferSource) => handleWrite(buf)),
  };

  const txChar = {
    properties: { notify: false, write: true, writeWithoutResponse: true },
    writeValueWithoutResponse: vi.fn(async (buf: BufferSource) => handleWrite(buf)),
    writeValueWithResponse: vi.fn(async (buf: BufferSource) => handleWrite(buf)),
    writeValue: vi.fn(async (buf: BufferSource) => handleWrite(buf)),
  };

  const uartService = {
    getCharacteristic: vi.fn(async (uuid: string) => {
      if (uuid === BLE_UART_CHAR_UUID) return rxChar;
      if (uuid === BLE_UART_WRITE_CHAR_UUID && opts.splitTxChar) return txChar;
      throw new Error(`Unknown characteristic ${uuid}`);
    }),
  };

  const server = {
    connected: true,
    getPrimaryService: vi.fn(async (uuid: string) => {
      if (uuid === BLE_UART_SERVICE_UUID) return uartService;
      throw new Error(`No service ${uuid}`);
    }),
  };

  const gatt = {
    connected: false,
    connect: vi.fn(async () => {
      gatt.connected = true;
      return server;
    }),
    disconnect: vi.fn(() => {
      gatt.connected = false;
      disconnectListeners.forEach((cb) => cb());
    }),
  };

  const device = {
    id: 'mke-m15-1',
    name: opts.name ?? 'JDY-33-BLE',
    gatt,
    addEventListener: vi.fn((ev: string, cb: () => void) => {
      if (ev === 'gattserverdisconnected') disconnectListeners.add(cb);
    }),
    removeEventListener: vi.fn((ev: string, cb: () => void) => {
      if (ev === 'gattserverdisconnected') disconnectListeners.delete(cb);
    }),
  };

  return { device, rxChar, txChar, received, rawChunks, emitNotify };
}

function stubBluetooth(device: unknown) {
  const requestDevice = vi.fn(async () => device);
  vi.stubGlobal('navigator', { bluetooth: { requestDevice } });
  return requestDevice;
}

afterEach(() => vi.unstubAllGlobals());

describe('BleTransport (BLE UART — MKE-M15 / JDY-33)', () => {
  it('requestDevice lọc cả ESP32 và MKE-M15 / JDY-33 (0xFFE0, JDY-, MKE-)', async () => {
    const fake = fakeMkeM15Device();
    const requestDevice = stubBluetooth(fake.device);
    const t = new BleTransport();
    await t.requestDevice();

    const arg = (requestDevice.mock.calls as unknown as [RequestDeviceOptions][])[0]?.[0];
    expect(arg).toBeDefined();
    expect('filters' in arg ? arg.filters : []).toEqual(
      expect.arrayContaining([
        { services: [SERVICE_UUID] },
        { services: [BLE_UART_SERVICE_UUID] },
        { namePrefix: 'JDY-' },
        { namePrefix: 'MKE-' },
      ]),
    );
    expect(arg.optionalServices).toEqual(expect.arrayContaining([SERVICE_UUID, BLE_UART_SERVICE_UUID]));
  });

  it('kết nối MKE-M15 qua 0xFFE0/0xFFE1: HELLO, CONTROL, CONFIG, TEST và nhận TELEMETRY', async () => {
    const fake = fakeMkeM15Device({ helloName: 'RC-Car-MKE1' });
    stubBluetooth(fake.device);
    const t = new BleTransport();

    await t.connect();
    expect(t.getStatus()).toMatchObject({ state: 'connected', deviceName: 'RC-Car-MKE1' });
    expect(t.hasConfig()).toBe(true);
    expect(t.hasTest()).toBe(true);

    expect(t.send(encodeControl(5, { x: -50, y: 100, flags: 0x20, speedPwm: 200, dpad: 0x01 }))).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(fake.received.find((f) => f.type === FrameType.Control)?.payload).toEqual([5, 100, 206, 0x20, 200, 0x01]);

    expect(t.sendTest(1, 40)).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(fake.received.find((f) => f.type === FrameType.Test)?.payload).toEqual([1, 40]);

    const cfg = await t.readConfig();
    expect(cfg).toMatchObject({ trim: [92, 100, 100, 100], minPwm: 30, invertMask: 1 });

    await t.writeConfig({
      trim: [95, 95, 100, 100],
      minPwm: 40,
      invertMask: 2,
      turnSpeed: 100,
      customMatrix: false,
      matrix: {
        fwd: [0, 0, 0, 0],
        side: [0, 0, 0, 0],
        turn: [0, 0, 0, 0],
      },
    });
    expect(fake.received.find((f) => f.type === FrameType.Config)?.payload[1]).toBe(95);
    // Mọi gói ghi qua BLE đều không vượt quá MTU mặc định 20 byte.
    expect(fake.rawChunks.every((c) => c.length <= 20)).toBe(true);

    const telem: number[] = [];
    t.onTelemetry((x) => telem.push(x.lastSeq));
    // Giả lập notify bị cắt thành 2 mảnh qua BLE
    const frame = encodeFrame(FrameType.Telemetry, Uint8Array.of(0, 0, 0x04, 5));
    fake.emitNotify(frame.subarray(0, 4));
    fake.emitNotify(frame.subarray(4));
    expect(telem).toEqual([5]);

    t.disconnect();
    expect(t.getStatus().state).toBe('disconnected');
  });

  it('tự dùng 0xFFE2 để ghi khi 0xFFE1 chỉ hỗ trợ Notify', async () => {
    const fake = fakeMkeM15Device({ splitTxChar: true });
    stubBluetooth(fake.device);
    const t = new BleTransport();

    await t.connect();
    expect(t.getStatus().state).toBe('connected');
    expect(fake.txChar.writeValueWithoutResponse).toHaveBeenCalled();
    expect(fake.rxChar.writeValueWithoutResponse).not.toHaveBeenCalled();
    t.disconnect();
  });

  it('xe không trả lời HELLO: vẫn kết nối lái được với tên thiết bị BLE, tắt CONFIG / TEST', async () => {
    const fake = fakeMkeM15Device({ answerHello: false, name: 'JDY-33-BLE' });
    stubBluetooth(fake.device);
    const t = new BleTransport();

    await t.connect();
    expect(t.getStatus()).toMatchObject({ state: 'connected', deviceName: 'JDY-33-BLE' });
    expect(t.hasConfig()).toBe(false);
    expect(t.hasTest()).toBe(false);
    expect(t.send(encodeControl(1, { x: 0, y: 80, flags: 0 }))).toBe(true);
    t.disconnect();
  }, 5000);
});
