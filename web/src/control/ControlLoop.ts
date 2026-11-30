import { CONTROL_INTERVAL_MS } from '../protocol/constants';
import { encodeControl, NEUTRAL_INPUT, type ControlInput } from '../protocol/packet';
import type { Transport } from '../transport/Transport';

/** Đi một bước từ `from` về phía `to`, mỗi bước tối đa `step`. */
export function rampToward(from: number, to: number, step: number): number {
  if (Math.abs(to - from) <= step) return to;
  return from + Math.sign(to - from) * step;
}

/**
 * Gửi lệnh điều khiển liên tục 30 Hz khi đã kết nối (kiêm heartbeat cho failsafe).
 * Input được ghi vào qua setInput() từ bất kỳ nguồn nào (nút hướng, joystick, gamepad...)
 * mà không gây re-render React.
 *
 * Tăng tốc mềm: x, y gửi đi không nhảy ngay tới giá trị joystick mà tăng/giảm dần,
 * đi hết 0 -> 100 trong `softAccelMs` (0 = tắt). Nút bấm (flags) luôn gửi ngay.
 */
export class ControlLoop {
  private input: ControlInput = { ...NEUTRAL_INPUT };
  /** x, y đang gửi (đã làm mềm). */
  private sent = { x: 0, y: 0 };
  private softAccelMs = 0;
  private lastTick = 0;
  private seq = 0;
  private wasConnected = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Lệnh của nhịp gần nhất (đã làm mềm) — cái xe thực sự nhận khi đang kết nối. */
  private output: ControlInput = { ...NEUTRAL_INPUT };
  private listeners = new Set<() => void>();

  constructor(private readonly transport: Transport) {}

  /** Lệnh đang gửi; đổi tham chiếu chỉ khi giá trị đổi (dùng được với useSyncExternalStore). */
  getOutput = (): ControlInput => this.output;

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  private publish(next: ControlInput): void {
    const o = this.output;
    if (o.x === next.x && o.y === next.y && o.flags === next.flags && o.speedPwm === next.speedPwm && o.dpad === next.dpad) return;
    this.output = next;
    this.listeners.forEach((cb) => cb());
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(this.tick, CONTROL_INTERVAL_MS);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }

  setInput(patch: Partial<ControlInput>): void {
    this.input = { ...this.input, ...patch };
  }

  /** Dừng ngay: cả lệnh đích lẫn giá trị đang gửi về 0 (không làm mềm). */
  resetInput(): void {
    // Giữ mức tốc độ (speedPwm): chỉ dừng, không đổi mức.
    this.input = { ...NEUTRAL_INPUT, speedPwm: this.input.speedPwm };
    this.sent = { x: 0, y: 0 };
    this.publish({ ...this.input });
  }

  setSoftAccel(ms: number): void {
    this.softAccelMs = Math.max(0, ms);
  }

  /** Tính x, y sẽ gửi ở nhịp này (public để test). */
  nextOutput(now: number): ControlInput {
    const dt = this.lastTick ? Math.min(now - this.lastTick, 200) : CONTROL_INTERVAL_MS;
    this.lastTick = now;
    const step = this.softAccelMs > 0 ? (100 * dt) / this.softAccelMs : Infinity;
    this.sent = {
      x: rampToward(this.sent.x, this.input.x, step),
      y: rampToward(this.sent.y, this.input.y, step),
    };
    const out = { ...this.input, x: this.sent.x, y: this.sent.y };
    this.publish(out);
    return out;
  }

  private tick = (): void => {
    const connected = this.transport.getStatus().state === 'connected';
    if (connected !== this.wasConnected) {
      // Vừa kết nối / mất kết nối: tăng tốc mềm bắt đầu lại từ 0.
      this.wasConnected = connected;
      this.sent = { x: 0, y: 0 };
      this.lastTick = 0;
    }
    // Chưa kết nối vẫn tính (không gửi) để màn hình xem trước được tốc độ.
    const out = this.nextOutput(Date.now());
    if (!connected) return;
    const nextSeq = (this.seq + 1) & 0xff;
    if (this.transport.send(encodeControl(nextSeq, out))) this.seq = nextSeq;
  };

  /** Trang bị ẩn -> về trung tính, gửi lệnh dừng và ngừng gửi (ESP32 failsafe sau 500 ms). */
  private handleVisibility = (): void => {
    if (document.hidden) {
      this.resetInput();
      this.tick();
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
    } else if (!this.timer) {
      this.timer = setInterval(this.tick, CONTROL_INTERVAL_MS);
    }
  };
}
