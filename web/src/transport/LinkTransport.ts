import type { CarConfig, Telemetry } from '../protocol/packet';
import type { Transport, TransportStatus } from './Transport';

/** ble = Bluetooth Low Energy (ESP32); classic = Bluetooth Classic SPP (HC-05, JDY-33...). */
export type LinkKind = 'ble' | 'classic';

export const LINK_KIND_STORAGE_KEY = '@nqft/link-kind';

/**
 * Bluetooth Classic (HC-05 / JDY-33) đang phát triển: chưa cho chọn, app luôn dùng BLE.
 * Mã nguồn SerialTransport vẫn giữ; đổi thành true để bật lại.
 */
export const CLASSIC_AVAILABLE = false;

export function isLinkAvailable(kind: LinkKind): boolean {
  return kind === 'ble' || CLASSIC_AVAILABLE;
}

export function loadLinkKind(): LinkKind {
  try {
    return localStorage.getItem(LINK_KIND_STORAGE_KEY) === 'classic' && CLASSIC_AVAILABLE ? 'classic' : 'ble';
  } catch {
    return 'ble';
  }
}

function saveLinkKind(kind: LinkKind): void {
  try {
    localStorage.setItem(LINK_KIND_STORAGE_KEY, kind);
  } catch {
    /* chế độ riêng tư: chỉ nhớ trong phiên */
  }
}

/**
 * Một Transport duy nhất cho cả app, bên trong chuyển giữa BLE và Bluetooth Classic.
 * ControlLoop và giao diện chỉ thấy Transport này, không cần biết đang dùng loại nào.
 */
export class LinkTransport implements Transport {
  private kind: LinkKind;
  private statusListeners = new Set<(s: TransportStatus) => void>();
  private telemetryListeners = new Set<(t: Telemetry) => void>();
  private kindListeners = new Set<() => void>();

  constructor(
    private readonly links: Record<LinkKind, Transport>,
    initial: LinkKind = loadLinkKind(),
  ) {
    this.kind = isLinkAvailable(initial) ? initial : 'ble';
    for (const k of ['ble', 'classic'] as const) {
      links[k].onStatusChange((s) => k === this.kind && this.statusListeners.forEach((cb) => cb(s)));
      links[k].onTelemetry((t) => k === this.kind && this.telemetryListeners.forEach((cb) => cb(t)));
    }
  }

  getKind = (): LinkKind => this.kind;

  onKindChange = (cb: () => void): (() => void) => {
    this.kindListeners.add(cb);
    return () => this.kindListeners.delete(cb);
  };

  /** Đổi loại kết nối: ngắt kết nối hiện tại (nếu có) rồi chuyển. */
  setKind(kind: LinkKind): void {
    if (kind === this.kind || !isLinkAvailable(kind)) return;
    if (this.current.getStatus().state !== 'disconnected') this.current.disconnect();
    this.kind = kind;
    saveLinkKind(kind);
    this.kindListeners.forEach((cb) => cb());
    const s = this.current.getStatus();
    this.statusListeners.forEach((cb) => cb(s));
  }

  private get current(): Transport {
    return this.links[this.kind];
  }

  connect(): Promise<void> {
    return this.current.connect();
  }
  requestDevice(): Promise<{ id: string; name: string | null } | null> {
    return this.current.requestDevice();
  }
  connectSelected(): Promise<void> {
    return this.current.connectSelected();
  }
  disconnect(): void {
    this.current.disconnect();
  }
  send(packet: Uint8Array<ArrayBuffer>): boolean {
    return this.current.send(packet);
  }
  getStatus(): TransportStatus {
    return this.current.getStatus();
  }
  onStatusChange(cb: (s: TransportStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }
  onTelemetry(cb: (t: Telemetry) => void): () => void {
    this.telemetryListeners.add(cb);
    return () => this.telemetryListeners.delete(cb);
  }
  hasConfig(): boolean {
    return this.current.hasConfig();
  }
  hasTest(): boolean {
    return this.current.hasTest();
  }
  readConfig(): Promise<CarConfig | null> {
    return this.current.readConfig();
  }
  writeConfig(config: CarConfig): Promise<void> {
    return this.current.writeConfig(config);
  }
  sendTest(wheel: number | null, speed: number): boolean {
    return this.current.sendTest(wheel, speed);
  }
}
