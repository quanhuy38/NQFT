import {
  BLE_UART_CHAR_UUID,
  BLE_UART_CHUNK_LEN,
  BLE_UART_WRITE_CHAR_UUID,
  CONFIG_PACKET_LEN,
} from '../protocol/constants';
import { decodeConfig, decodeTelemetry, encodeConfig, encodeTest, type CarConfig, type Telemetry } from '../protocol/packet';
import { decodeHello, encodeFrame, FrameParser, FrameType, type Frame } from '../protocol/serialFrame';

const HELLO_TIMEOUT_MS = 1200;
const CONFIG_TIMEOUT_MS = 1000;

/**
 * Phiên giao tiếp BLE UART (service 0xFFE0, characteristic 0xFFE1 / 0xFFE2)
 * cho mạch MKE-M15 (JDY-33) / HM-10.
 *
 * Dùng chung định dạng khung `serialFrame` (`A5 type len payload ck`) với Bluetooth Classic,
 * vì MKE-M15 chuyển tiếp trong suốt giữa BLE FFE1 và cổng UART của Arduino.
 * Mọi thao tác ghi đi qua hàng đợi tuần tự và cắt tối đa 20 byte/lần (MTU BLE mặc định)
 * để tránh xung đột GATT giữa CONTROL 30 Hz với HELLO / CONFIG / TEST.
 */
export class BleUartLink {
  private parser = new FrameParser();
  private waiters: { type: number; resolve: (f: Frame | null) => void; timer: ReturnType<typeof setTimeout> }[] = [];
  private pendingWrites = 0;
  private writeChain: Promise<void> = Promise.resolve();
  private disposed = false;

  private constructor(
    private readonly rxChar: BluetoothRemoteGATTCharacteristic,
    private readonly txChar: BluetoothRemoteGATTCharacteristic,
    private readonly onTelemetry: (t: Telemetry) => void,
    private readonly caps: { config: boolean; test: boolean },
    public readonly deviceName: string | null,
  ) {}

  static async open(
    service: BluetoothRemoteGATTService,
    onTelemetry: (t: Telemetry) => void,
  ): Promise<BleUartLink> {
    const rxChar = await service.getCharacteristic(BLE_UART_CHAR_UUID);
    let txChar = rxChar;
    const props = rxChar.properties;
    if (props && !props.write && !props.writeWithoutResponse) {
      txChar = await service.getCharacteristic(BLE_UART_WRITE_CHAR_UUID).catch(() => rxChar);
    }

    const caps = { config: false, test: false };
    const link = new BleUartLink(rxChar, txChar, onTelemetry, caps, null);
    rxChar.addEventListener('characteristicvaluechanged', link.handleNotification);
    try {
      await rxChar.startNotifications();

      // Chào xe để biết tên + xe có hỗ trợ CONFIG / TEST không. Xe không trả lời vẫn lái được.
      let hello = null;
      for (let i = 0; i < 2 && !hello && !link.disposed; i++) {
        const reply = link.waitFor(FrameType.Hello, HELLO_TIMEOUT_MS);
        await link.write(encodeFrame(FrameType.Hello), false);
        const f = await reply;
        hello = f ? decodeHello(f.payload) : null;
      }
      caps.config = hello?.hasConfig ?? false;
      caps.test = hello?.hasTest ?? false;
      if (!hello) console.info('[BLE-UART] Xe khong tra loi HELLO: van gui CONTROL, tat Luu vao xe / Kiem tra');
      return Object.assign(link, { deviceName: hello?.name ?? null });
    } catch (e) {
      link.dispose();
      throw e;
    }
  }

  send(packet: Uint8Array<ArrayBuffer>): boolean {
    if (this.disposed || this.pendingWrites > 0) return false;
    void this.write(encodeFrame(FrameType.Control, packet), false).catch((e) => {
      if (!this.disposed) console.warn('[BLE-UART] write CONTROL failed', e);
    });
    return true;
  }

  hasConfig(): boolean {
    return this.caps.config;
  }

  hasTest(): boolean {
    return this.caps.test;
  }

  async readConfig(): Promise<CarConfig | null> {
    if (this.disposed || !this.caps.config) return null;
    const reply = this.waitFor(FrameType.Config, CONFIG_TIMEOUT_MS);
    try {
      await this.write(encodeFrame(FrameType.ConfigRead), false);
    } catch (e) {
      console.warn('[BLE-UART] write CONFIG_READ failed', e);
      return null;
    }
    const f = await reply;
    if (!f) return null;
    return decodeConfig(new DataView(f.payload.buffer, f.payload.byteOffset, f.payload.byteLength));
  }

  async writeConfig(config: CarConfig): Promise<void> {
    if (this.disposed || !this.caps.config) throw new Error('Chưa kết nối xe');
    const packet = encodeConfig(config);
    if (packet.length !== CONFIG_PACKET_LEN) throw new Error('Gói CONFIG sai kích thước');
    await this.write(encodeFrame(FrameType.Config, packet), true);
  }

  sendTest(wheel: number | null, speed: number): boolean {
    if (this.disposed || !this.caps.test || this.pendingWrites > 0) return false;
    void this.write(encodeFrame(FrameType.Test, encodeTest(wheel, speed)), false).catch((e) => {
      if (!this.disposed) console.warn('[BLE-UART] write TEST failed', e);
    });
    return true;
  }

  dispose(): void {
    this.disposed = true;
    this.rxChar.removeEventListener('characteristicvaluechanged', this.handleNotification);
    this.waiters.forEach((w) => {
      clearTimeout(w.timer);
      w.resolve(null);
    });
    this.waiters = [];
  }

  // ---------- nội bộ ----------

  private write(bytes: Uint8Array<ArrayBuffer>, preferResponse: boolean): Promise<void> {
    if (this.disposed) return Promise.reject(new Error('Chưa kết nối'));
    this.pendingWrites++;
    const run = this.writeChain.then(() => this.writeChunked(bytes, preferResponse));
    this.writeChain = run.catch(() => undefined);
    return run.finally(() => {
      this.pendingWrites--;
    });
  }

  private async writeChunked(bytes: Uint8Array<ArrayBuffer>, preferResponse: boolean): Promise<void> {
    for (let offset = 0; offset < bytes.length; offset += BLE_UART_CHUNK_LEN) {
      if (this.disposed) throw new Error('Đã ngắt kết nối');
      const end = Math.min(offset + BLE_UART_CHUNK_LEN, bytes.length);
      const chunk = new Uint8Array(new ArrayBuffer(end - offset));
      chunk.set(bytes.subarray(offset, end));
      await this.writeOne(chunk, preferResponse);
    }
  }

  private writeOne(chunk: Uint8Array<ArrayBuffer>, preferResponse: boolean): Promise<void> {
    const chr = this.txChar;
    const canWithoutResp = Boolean(chr.writeValueWithoutResponse) && (chr.properties?.writeWithoutResponse ?? true);
    const canWithResp = Boolean(chr.writeValueWithResponse) && (chr.properties?.write ?? true);
    if (preferResponse) {
      if (canWithResp) return chr.writeValueWithResponse(chunk);
      if (canWithoutResp) return chr.writeValueWithoutResponse(chunk);
      return chr.writeValue(chunk);
    }
    if (canWithoutResp) return chr.writeValueWithoutResponse(chunk);
    if (canWithResp) return chr.writeValueWithResponse(chunk);
    return chr.writeValue(chunk);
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

  private handleNotification = (ev: Event): void => {
    const value = (ev.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value || this.disposed) return;
    const chunk = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    for (const f of this.parser.push(chunk)) {
      const w = this.waiters.find((x) => x.type === f.type);
      if (w) {
        clearTimeout(w.timer);
        this.waiters = this.waiters.filter((x) => x !== w);
        w.resolve(f);
        continue;
      }
      if (f.type === FrameType.Telemetry) {
        const t = decodeTelemetry(new DataView(f.payload.buffer, f.payload.byteOffset, f.payload.byteLength));
        if (t) this.onTelemetry(t);
      }
    }
  };
}
