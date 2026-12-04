// Đồng bộ với firmware/WUD_Tournaments/src/WUD_Protocol.h và docs/protocol.md
export const PROTOCOL_VERSION = 8;

export const SERVICE_UUID = '6e3a0001-8f5c-4b7a-9d2e-3c1f0a7b5e10';
export const CONTROL_CHAR_UUID = '6e3a0002-8f5c-4b7a-9d2e-3c1f0a7b5e10';
export const TELEMETRY_CHAR_UUID = '6e3a0003-8f5c-4b7a-9d2e-3c1f0a7b5e10';
/** Thông số từng bánh + ma trận hướng (12 byte), ghi khi bấm "Lưu vào xe". */
export const CONFIG_CHAR_UUID = '6e3a0004-8f5c-4b7a-9d2e-3c1f0a7b5e10';
/** Chạy thử 1 bánh (2 byte), gửi lặp lại khi giữ nút KIỂM TRA. */
export const TEST_CHAR_UUID = '6e3a0005-8f5c-4b7a-9d2e-3c1f0a7b5e10';

export const DEVICE_NAME_PREFIX = 'RC-Car-';

/** BLE UART (MKE-M15 / JDY-33 / HM-10): truyền khung serialFrame trong suốt qua BLE GATT. */
export const BLE_UART_SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';
export const BLE_UART_CHAR_UUID = '0000ffe1-0000-1000-8000-00805f9b34fb';
/** Dự phòng nếu firmware JDY-33 tách riêng characteristic ghi sang FFE2. */
export const BLE_UART_WRITE_CHAR_UUID = '0000ffe2-0000-1000-8000-00805f9b34fb';
/** Prefix tên BLE mặc định của module MKE-M15 / JDY-33 khi chưa đổi tên bằng lệnh AT. */
export const BLE_UART_NAME_PREFIXES = ['JDY-', 'MKE-'] as const;
/** Kích thước tối đa mỗi lần ghi BLE (MTU mặc định 23 - 3 header = 20 byte). */
export const BLE_UART_CHUNK_LEN = 20;

/** Gói CONTROL ngắn nhất xe chấp nhận (firmware cũ chỉ đọc 4 byte đầu). */
export const CONTROL_PACKET_LEN = 4;
/** v6: thêm byte 4 = PWM của mức tốc độ (Chậm 140 / Vừa 200 / Nhanh 255). */
export const CONTROL_SPEED_PACKET_LEN = 5;
/**
 * v8: web luôn gửi 6 byte [seq, y, x, flags, speedPwm, dpad].
 * byte 4 = 0: không có mức tốc độ (chế độ thường) -> xe hiểu là 255.
 * byte 5 = 4 nút D-pad, bit 0..3 = LÊN, XUỐNG, TRÁI, PHẢI.
 */
export const CONTROL_FULL_PACKET_LEN = 6;
export const TELEMETRY_PACKET_LEN = 4;
/** v7: + 4 byte |PWM| FL, FR, BL, BR + 1 byte chiều (bit 0..3 = bánh đó quay lùi). */
export const TELEMETRY_PWM_PACKET_LEN = 9;
export const CONFIG_PACKET_LEN = 12;
/** CONFIG v1 (firmware 0.1.x): 8 byte, không có ma trận. */
export const CONFIG_V1_LEN = 8;
export const CONFIG_VERSION = 2;
export const TEST_PACKET_LEN = 2;
/** Byte bánh = 0xFF: dừng chạy thử. */
export const TEST_STOP = 0xff;
/** Gửi lại gói TEST mỗi 100 ms khi đang giữ nút (xe tự dừng nếu 300 ms không nhận). */
export const TEST_INTERVAL_MS = 100;

/** Tần số gửi lệnh: 30 Hz */
export const CONTROL_INTERVAL_MS = 33;

/**
 * Byte flags (v4): mỗi bit = 1 nút đang giữ, nên gửi được nhiều nút cùng lúc.
 * Bit 6..7 = nút quẹo trái/phải, chỉ hiện khi bánh omni/mecanum.
 */
export const ButtonBit = {
  Func1: 1 << 0,
  Func2: 1 << 1,
  Square: 1 << 2, // □
  Circle: 1 << 3, // ○
  Triangle: 1 << 4, // △ (cản banh)
  Cross: 1 << 5, // ✕ (sút banh)
  TurnLeft: 1 << 6,
  TurnRight: 1 << 7,
  // v8: 4 nút D-pad, gửi ở byte 5 (bit 0..3). Ở web và trong thư viện đánh số tiếp theo: bit 8..11.
  Up: 1 << 8,
  Down: 1 << 9,
  Left: 1 << 10,
  Right: 1 << 11,
} as const;
export type ButtonBitValue = (typeof ButtonBit)[keyof typeof ButtonBit];
/** 6 nút người dùng bấm trực tiếp (bit 0..5); bit 6..7 do nút quẹo tạo ra. */
export const BUTTON_MASK = 0x3f;
/** Bit 8..11 (ButtonBit.Up..Right) = 4 nút D-pad; dịch phải DPAD_SHIFT ra byte 5 của CONTROL. */
export const DPAD_MASK = 0xf00;
export const DPAD_SHIFT = 8;

export const TelemetryStatus = {
  Failsafe: 1 << 0,
  /** Trong code chưa khai báo chân PWM (EN) -> không có mức Chậm/Vừa/Nhanh. */
  NoPwmPin: 1 << 1,
  /** Xe hiểu byte speedPwm của gói CONTROL (firmware từ 0.3.0). */
  SpeedPwm: 1 << 2,
  /** v7: byte 4..8 có PWM thật của 4 bánh do code trên xe báo (Car.reportPwm). */
  PwmReport: 1 << 3,
} as const;
