import { CONFIG_PACKET_LEN } from '../protocol/constants';
import { decodeConfig, decodeTelemetry, encodeConfig, encodeTest, type CarConfig, type Telemetry } from '../protocol/packet';
import { decodeHello, encodeFrame, FrameParser, FrameType, type Frame } from '../protocol/serialFrame';
import type { ConnectionState, Transport, TransportErrorCode, TransportStatus } from './Transport';

/** Serial Port Profile — dịch vụ RFCOMM của HC-05, JDY-33, HC-06... */
export const SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb';
/** Với RFCOMM, baud rate do module quyết định; Web Serial vẫn bắt buộc có tham số này. */
const BAUD_RATE = 9600;
const HELLO_TIMEOUT_MS = 1200;
const CONFIG_TIMEOUT_MS = 1000;
/** Đã từng nhận dữ liệu từ xe mà im quá lâu -> coi như mất kết nối (Android không báo ngắt RFCOMM). */
const SILENCE_TIMEOUT_MS = 3000;
const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_BASE_DELAY_MS = 700;
const FALLBACK_NAME = 'Bluetooth Classic';

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.serial;
}

/**
 * Kết nối xe qua Bluetooth Classic (SPP) bằng Web Serial.
 * Chrome máy tính 117+ và Chrome Android bản mới; iPhone / Firefox / Safari không hỗ trợ.
 * Thiết bị phải được ghép đôi (pair) trong cài đặt Bluetooth của máy trước.
 */
export class SerialTransport implements Transport {
  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private parser = new FrameParser();
  private pendingWrites = 0;
  private writeChain: Promise<void> = Promise.resolve();
  private waiters: { type: number; resolve: (f: Frame | null) => void; timer: ReturnType<typeof setTimeout> }[] = [];
  private caps = { config: false, test: false };
  private lastRxMs = 0;
  private everReceived = false;
  private silenceTimer: ReturnType<typeof setInterval> | null = null;
  private userDisconnect = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private status: TransportStatus = { state: 'disconnected', deviceName: null, error: null, errorCode: null };
  private statusListeners = new Set<(s: TransportStatus) => void>();
  private telemetryListeners = new Set<(t: Telemetry) => void>();

  async connect(): Promise<void> {
    if (await this.requestDevice()) await this.connectSelected();
  }

  async requestDevice(): Promise<{ id: string; name: string | null } | null> {
    if (!isWebSerialSupported()) {
      this.setStatus({
        state: 'disconnected',
        error:
          'Trình duyệt này chưa hỗ trợ Bluetooth Classic (Web Serial). Dùng Chrome trên máy tính hoặc Chrome Android bản mới; iPhone không hỗ trợ. Hoặc đổi lại BLE trong Cài đặt.',
        errorCode: 'unsupported',
      });
      return null;
    }
    if (this.status.state !== 'disconnected') return null;
    this.setStatus({ error: null, errorCode: null });
    try {
      const port = await navigator.serial!.requestPort({
        filters: [{ bluetoothServiceClassId: SPP_UUID }],
        allowedBluetoothServiceClassIds: [SPP_UUID],
      });
      this.port = port;
      this.setStatus({ deviceName: null });
      return { id: 'serial', name: 'Thiết bị Bluetooth Classic' };
    } catch (e) {
      const failure = classifySerialError(e);
      this.setStatus({ state: 'disconnected', ...failure });
      if (failure.error) console.warn('[SPP] requestPort failed', e);
      return null;
    }
  }

  async connectSelected(): Promise<void> {
    if (!this.port || this.status.state !== 'disconnected') return;
    this.userDisconnect = false;
    try {
      await this.open('connecting');
    } catch (e) {
      this.userDisconnect = true;
      await this.close();
      this.setStatus({
        state: 'disconnected',
        error: `Không mở được kết nối — ${errorMessage(e)}. Hãy ghép đôi (pair) module trong cài đặt Bluetooth của máy trước (mã PIN thường là 1234 hoặc 0000) và bật nguồn xe.`,
        errorCode: 'connection',
      });
    }
  }

  disconnect(): void {
    this.userDisconnect = true;
    this.clearReconnect();
    void this.close().then(() => this.setStatus({ state: 'disconnected', error: null, errorCode: null }));
  }

  send(packet: Uint8Array<ArrayBuffer>): boolean {
    if (this.status.state !== 'connected' || this.pendingWrites > 0) return false;
    void this.write(encodeFrame(FrameType.Control, packet)).catch(() => undefined);
    return true;
  }

  hasConfig(): boolean {
    return this.caps.config;
  }

  hasTest(): boolean {
    return this.caps.test;
  }

  async readConfig(): Promise<CarConfig | null> {
    if (!this.caps.config || this.status.state !== 'connected') return null;
    const reply = this.waitFor(FrameType.Config, CONFIG_TIMEOUT_MS);
    try {
      await this.write(encodeFrame(FrameType.ConfigRead));
    } catch {
      return null;
    }
    const f = await reply;
    if (!f) return null;
    return decodeConfig(new DataView(f.payload.buffer, f.payload.byteOffset, f.payload.byteLength));
  }

  async writeConfig(config: CarConfig): Promise<void> {
    if (!this.caps.config || this.status.state !== 'connected') throw new Error('Chưa kết nối xe');
    const packet = encodeConfig(config);
    if (packet.length !== CONFIG_PACKET_LEN) throw new Error('Gói CONFIG sai kích thước');
    await this.write(encodeFrame(FrameType.Config, packet));
  }

  sendTest(wheel: number | null, speed: number): boolean {
    if (!this.caps.test || this.status.state !== 'connected' || this.pendingWrites > 0) return false;
    void this.write(encodeFrame(FrameType.Test, encodeTest(wheel, speed))).catch(() => undefined);
    return true;
  }

  getStatus(): TransportStatus {
    return this.status;
  }

  onStatusChange(cb: (s: TransportStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  onTelemetry(cb: (t: Telemetry) => void): () => void {
    this.telemetryListeners.add(cb);
    return () => this.telemetryListeners.delete(cb);
  }

  // ---------- nội bộ ----------

  private async open(state: ConnectionState): Promise<void> {
    const port = this.port;
    if (!port) throw new Error('Chưa chọn thiết bị');
    this.setStatus({ state, error: null, errorCode: null });
    await port.open({ baudRate: BAUD_RATE });
    if (!port.readable || !port.writable) throw new Error('Cổng không đọc/ghi được');
    this.parser = new FrameParser();
    this.writer = port.writable.getWriter();
    this.reader = port.readable.getReader();
    this.pendingWrites = 0;
    this.writeChain = Promise.resolve();
    this.everReceived = false;
    this.lastRxMs = Date.now();
    void this.readLoop(this.reader);

    // Chào xe để biết tên + xe có ô CONFIG / TEST không. Xe không trả lời vẫn lái được.
    let hello = null;
    for (let i = 0; i < 2 && !hello; i++) {
      const reply = this.waitFor(FrameType.Hello, HELLO_TIMEOUT_MS);
      await this.write(encodeFrame(FrameType.Hello));
      const f = await reply;
      hello = f ? decodeHello(f.payload) : null;
    }
    this.caps = { config: hello?.hasConfig ?? false, test: hello?.hasTest ?? false };
    if (!hello) console.info('[SPP] Xe khong tra loi HELLO: van gui CONTROL, tat Luu vao xe / Kiem tra');
    this.startSilenceWatch();
    this.setStatus({ state: 'connected', deviceName: hello?.name ?? FALLBACK_NAME, error: null, errorCode: null });
  }

  private write(bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    const writer = this.writer;
    if (!writer) return Promise.reject(new Error('Chưa kết nối'));
    this.pendingWrites++;
    const run = this.writeChain.then(() => writer.write(bytes));
    this.writeChain = run.catch(() => undefined);
    return run
      .catch((e) => {
        console.warn('[SPP] write failed', e);
        this.handleLost();
        throw e;
      })
      .finally(() => {
        this.pendingWrites--;
      });
  }

  private waitFor(type: number, timeoutMs: number): Promise<Frame | null> {
    return new Promise((resolve) => {
      const w = {
        type,
        resolve,
        timer: setTimeout(() => {
          this.waiters = this.waiters.filter((x) => x !== w);
          resolve(null);
        }, timeoutMs),
      };
      this.waiters.push(w);
    });
  }

  private async readLoop(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) this.handleBytes(value);
      }
    } catch (e) {
      if (!this.userDisconnect) console.warn('[SPP] read failed', e);
    }
    if (reader === this.reader) this.handleLost();
  }

  private handleBytes(chunk: Uint8Array): void {
    this.lastRxMs = Date.now();
    for (const f of this.parser.push(chunk)) {
      this.everReceived = true;
      const w = this.waiters.find((x) => x.type === f.type);
      if (w) {
        clearTimeout(w.timer);
        this.waiters = this.waiters.filter((x) => x !== w);
        w.resolve(f);
        continue;
      }
      if (f.type === FrameType.Telemetry) {
        const t = decodeTelemetry(new DataView(f.payload.buffer, f.payload.byteOffset, f.payload.byteLength));
        if (t) this.telemetryListeners.forEach((cb) => cb(t));
      }
    }
  }

  private startSilenceWatch(): void {
    this.stopSilenceWatch();
    this.silenceTimer = setInterval(() => {
      if (this.everReceived && Date.now() - this.lastRxMs > SILENCE_TIMEOUT_MS) {
        console.warn('[SPP] Xe im lang qua lau -> coi nhu mat ket noi');
        this.handleLost();
      }
    }, 1000);
  }

  private stopSilenceWatch(): void {
    if (this.silenceTimer) clearInterval(this.silenceTimer);
    this.silenceTimer = null;
  }

  private lostHandling = false;

  private handleLost(): void {
    if (this.userDisconnect || this.lostHandling) return;
    if (this.status.state !== 'connected') return; // đang mở / đang thử lại tự xử lý
    this.lostHandling = true;
    void this.close().then(() => {
      this.lostHandling = false;
      this.scheduleReconnect(1);
    });
  }

  private scheduleReconnect(attempt: number): void {
    if (this.userDisconnect) return;
    if (attempt > MAX_RECONNECT_ATTEMPTS || !this.port) {
      this.setStatus({ state: 'disconnected', error: 'Mất kết nối, không thể kết nối lại. Bấm BLUETOOTH để thử lại.', errorCode: 'connection' });
      return;
    }
    this.setStatus({ state: 'reconnecting', error: null, errorCode: null });
    this.clearReconnect();
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      if (this.userDisconnect) return;
      try {
        await this.open('reconnecting');
      } catch (e) {
        console.warn(`[SPP] reconnect ${attempt} failed`, e);
        await this.close();
        this.scheduleReconnect(attempt + 1);
      }
    }, RECONNECT_BASE_DELAY_MS * attempt);
  }

  private clearReconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  /** Đóng cổng (giữ lại `port` để kết nối lại). */
  private async close(): Promise<void> {
    this.stopSilenceWatch();
    this.waiters.forEach((w) => {
      clearTimeout(w.timer);
      w.resolve(null);
    });
    this.waiters = [];
    const reader = this.reader;
    const writer = this.writer;
    this.reader = null;
    this.writer = null;
    this.caps = { config: false, test: false };
    try {
      await reader?.cancel();
    } catch {
      /* đã đóng */
    }
    reader?.releaseLock();
    try {
      writer?.releaseLock();
    } catch {
      /* còn lệnh ghi dở */
    }
    try {
      await this.port?.close();
    } catch {
      /* cổng chưa mở hoặc đã đóng */
    }
  }

  private setStatus(patch: Partial<TransportStatus>): void {
    this.status = { ...this.status, ...patch };
    this.statusListeners.forEach((cb) => cb(this.status));
  }
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return `${e.name}: ${e.message}`;
  return String(e);
}

export function classifySerialError(e: unknown): { error: string | null; errorCode: TransportErrorCode | null } {
  const name = e instanceof Error ? e.name : '';
  const msg = e instanceof Error ? e.message.toLowerCase() : String(e).toLowerCase();
  // Chrome: "NotFoundError: No port selected by the user." khi bấm Hủy.
  if (name === 'NotFoundError' || msg.includes('no port selected') || msg.includes('cancel')) {
    return { error: null, errorCode: null };
  }
  if (name === 'SecurityError' || name === 'NotAllowedError' || msg.includes('permission')) {
    return {
      error: 'Trình duyệt chặn quyền cổng serial/Bluetooth. Kiểm tra quyền "Thiết bị ở gần" của Chrome rồi thử lại.',
      errorCode: 'permission',
    };
  }
  return { error: `Không mở được danh sách thiết bị — ${errorMessage(e)}`, errorCode: 'other' };
}
