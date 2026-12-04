// rc_car_hc05 — xe RC Arduino Uno / Nano + module Bluetooth UART:
//   - MKE-M15 (JDY-33): hỗ trợ CẢ BLE (JDY-33-BLE, không cần pair, chạy được iPhone)
//     lẫn Bluetooth Classic (JDY-33-SPP, cần pair PIN 1234).
//   - HC-05 / HC-06: Bluetooth Classic (cần pair PIN 1234 hoặc 0000).
// Điều khiển bằng web gamepad NQFT (giao thức v8, đóng khung serial — xem docs/protocol.md).
// Không cần thư viện ngoài: chỉ SoftwareSerial + EEPROM có sẵn.
//
// Trên web:
//   - Cách 1 (khuyến nghị cho MKE-M15): Cài đặt -> Kiểu kết nối -> BLE -> bấm BLUETOOTH -> chọn JDY-33-BLE.
//   - Cách 2 (Classic SPP cho HC-05 / MKE-M15): Cài đặt -> Kiểu kết nối -> Bluetooth Classic,
//     ghép đôi (pair) module trong cài đặt Bluetooth của máy trước (PIN 1234 / 0000), rồi bấm BLUETOOTH -> Scan.
//
// Có đủ: lái (STD / MECANUM), mức tốc độ Chậm/Vừa/Nhanh, failsafe 500 ms, 8 nút, telemetry,
// "Lưu vào xe" (bù công suất, PWM tối thiểu, đảo chiều, ma trận hướng — lưu EEPROM), "KIỂM TRA" từng bánh,
// báo PWM thật của 4 bánh lên web (ô FL / FR / RL / RR).
// Joystick gửi độ kéo -100..100 -> chạy nhanh chậm theo độ kéo. D-pad gửi 4 nút (byte 5) -> sketch này
// coi mỗi nút như kéo joystick hết cỡ theo hướng đó.
// Web ngoài chế độ TEST gửi gói 4 byte (không có mức tốc độ) -> xe chạy PWM 255.
//
// ---------------- Đấu dây ----------------
// Module Bluetooth:
//   VCC -> 5V      GND -> GND
//   TX  -> D2      (Uno nhận)
//   RX  <- D4      - Với MKE-M15 (JDY-33 MakerEdu): có sẵn mạch chuyển mức 3.3V/5V -> cắm thẳng D4.
//                  - Với HC-05 / HC-06 / JDY-33 trần: QUA CẦU PHÂN ÁP D4 -- 1kΩ --+-- RX ; +-- 2kΩ -- GND
//                    (Uno xuất 5 V, chân RX của module trần chỉ chịu 3.3 V).
// 2 module L298N:
//   Bánh   IN1  IN2  PWM(EN)
//   FL     7    8    5
//   FR     11   12   6
//   BL     A0   A1   9
//   BR     A2   A3   10
// Rút jumper ENA / ENB trên L298N để chân PWM điều khiển được tốc độ.

#include <SoftwareSerial.h>
#include <EEPROM.h>
#include "WUD_SerialLink.h"

// ---------------- Cấu hình (sửa theo xe) ----------------
const char CAR_NAME[] = "RC-Car-UNO1";  // tên hiện trên web (tối đa 14 ký tự để gọn trong 1 gói BLE)
const uint8_t BT_RX = 2;                // nối TX của module
const uint8_t BT_TX = 4;                // nối RX của module (MKE-M15 nối thẳng; HC-05 trần qua cầu phân áp)
const long BT_BAUD = 9600;              // MKE-M15 / JDY-33 / HC-05 mặc định 9600 (có thể đổi lên 19200/38400 bằng AT)

// Loại xe: false = STD (Ox là rẽ), true = MECANUM / OMNI (Ox là đi ngang).
const bool MECANUM = false;

struct WheelPins { uint8_t in1, in2, en; bool reverse; };
// reverse = true nếu bánh quay ngược khi xe chạy tiến.
const WheelPins WHEELS[4] = {
  {7, 8, 5, false},     // FL
  {11, 12, 6, true},    // FR
  {A0, A1, 9, false},   // BL
  {A2, A3, 10, true},   // BR
};

// ---------------- Giao thức (đồng bộ với web/src/protocol/constants.ts) ----------------
const uint8_t PROTOCOL_VERSION = 8;
const uint8_t CONFIG_LEN = 12, CONFIG_V1_LEN = 8, CONFIG_VERSION = 2;
const uint8_t BIT_FUNC1 = 1 << 0, BIT_FUNC2 = 1 << 1, BIT_SQUARE = 1 << 2, BIT_CIRCLE = 1 << 3;
const uint8_t BIT_TRIANGLE = 1 << 4, BIT_CROSS = 1 << 5, BIT_TURN_LEFT = 1 << 6, BIT_TURN_RIGHT = 1 << 7;
const uint8_t TELEMETRY_FAILSAFE = 1 << 0, TELEMETRY_SPEED_PWM = 1 << 2, TELEMETRY_PWM_REPORT = 1 << 3;
const uint8_t DPAD_UP = 1 << 0, DPAD_DOWN = 1 << 1, DPAD_LEFT = 1 << 2, DPAD_RIGHT = 1 << 3;  // byte 5
const uint8_t TEST_STOP = 0xFF;

const unsigned long FAILSAFE_MS = 500;     // không có CONTROL quá 500 ms -> dừng
const unsigned long LINK_TIMEOUT_MS = 1500; // không nhận frame nào -> coi như mất kết nối
const unsigned long TELEMETRY_MS = 500;
// SoftwareSerial là bán song công (gửi telemetry sẽ tạm chặn nhận CONTROL), nên giới hạn ~6-7 lần/giây.
const unsigned long PWM_REPORT_MIN_MS = 150;
const unsigned long TEST_TIMEOUT_MS = 300;
const int EEPROM_ADDR = 0;
const uint8_t EEPROM_MAGIC = 0x5A;

SoftwareSerial bt(BT_RX, BT_TX);
FrameParser parser;

// Thông số nhận qua "Lưu vào xe" (giống CarConfig của thư viện ESP32).
struct Config {
  uint8_t trim[4];
  uint8_t minPwm;
  uint8_t invertMask;
  uint8_t turnSpeed;
  bool customMatrix;
  int8_t matrix[3][4];  // [Tiến, Ngang, Xoay][FL, FR, BL, BR]
} cfg = {{100, 100, 100, 100}, 0, 0, 100, false, {{0}}};

// Trạng thái tay cầm.
int8_t joyX = 0, joyY = 0;
uint8_t flags = 0, lastFlags = 0, lastSeq = 0, dpad = 0;
uint8_t speedPwm = 255;
bool connected = false, failsafe = true;
unsigned long lastControlMs = 0, lastRxMs = 0, lastTelemetryMs = 0;

// PWM đang xuất ra từng bánh (-255..255, âm = lùi), báo lên web.
int16_t wheelPwm[4] = {0, 0, 0, 0};
bool pwmDirty = true;

// Chạy thử 1 bánh.
uint8_t testWheel = TEST_STOP;
int8_t testSpeed = 0;
unsigned long lastTestMs = 0;

// ---------------- CONFIG ----------------
uint8_t packSigns(const int8_t* m) {
  uint8_t b = 0;
  for (int i = 0; i < 4; i++) b |= (m[i] > 0 ? 1 : (m[i] < 0 ? 3 : 0)) << (2 * i);
  return b;
}

void unpackSigns(uint8_t b, int8_t* m) {
  for (int i = 0; i < 4; i++) {
    uint8_t c = (b >> (2 * i)) & 3;
    m[i] = c == 1 ? 1 : (c == 3 ? -1 : 0);
  }
}

void encodeConfig(uint8_t* out) {
  out[0] = CONFIG_VERSION;
  for (int i = 0; i < 4; i++) out[1 + i] = cfg.trim[i];
  out[5] = cfg.minPwm;
  out[6] = cfg.invertMask;
  out[7] = cfg.turnSpeed;
  out[8] = cfg.customMatrix ? 1 : 0;
  for (int a = 0; a < 3; a++) out[9 + a] = packSigns(cfg.matrix[a]);
}

bool decodeConfig(const uint8_t* in, uint8_t len) {
  if (len < CONFIG_V1_LEN) return false;
  if (in[0] == 2 && len >= CONFIG_LEN) {
    cfg.customMatrix = in[8] & 1;
    for (int a = 0; a < 3; a++) unpackSigns(in[9 + a], cfg.matrix[a]);
  } else if (in[0] == 1) {
    cfg.customMatrix = false;
  } else {
    return false;
  }
  for (int i = 0; i < 4; i++) cfg.trim[i] = in[1 + i] > 100 ? 100 : in[1 + i];
  cfg.minPwm = in[5];
  cfg.invertMask = in[6] & 0x0F;
  cfg.turnSpeed = in[7] > 100 ? 100 : in[7];
  return true;
}

void loadConfig() {
  if (EEPROM.read(EEPROM_ADDR) != EEPROM_MAGIC) return;  // chưa từng lưu
  uint8_t raw[CONFIG_LEN];
  for (int i = 0; i < CONFIG_LEN; i++) raw[i] = EEPROM.read(EEPROM_ADDR + 1 + i);
  decodeConfig(raw, CONFIG_LEN);
}

void saveConfig() {
  uint8_t raw[CONFIG_LEN];
  encodeConfig(raw);
  EEPROM.update(EEPROM_ADDR, EEPROM_MAGIC);
  for (int i = 0; i < CONFIG_LEN; i++) EEPROM.update(EEPROM_ADDR + 1 + i, raw[i]);
}

// ---------------- Bánh xe ----------------
// speed -100..100 (dương = tiến). raw = true: chạy thử (bỏ qua bù / PWM tối thiểu / đảo chiều của CONFIG).
void setWheel(uint8_t i, int speed, bool raw) {
  const WheelPins& w = WHEELS[i];
  speed = constrain(speed, -100, 100);
  bool rev = w.reverse;
  long duty;
  if (raw) {
    duty = (long)abs(speed) * 255 / 100;
  } else {
    if ((cfg.invertMask >> i) & 1) rev = !rev;
    duty = (long)abs(speed) * speedPwm * cfg.trim[i] / 10000L;
    if (duty > 0 && duty < cfg.minPwm) duty = cfg.minPwm;
  }
  if (duty > 255) duty = 255;
  // Báo lên web theo chiều của BÁNH (dương = tiến), không phải chiều dây motor.
  int16_t reported = (speed == 0 || duty == 0) ? 0 : (speed > 0 ? (int16_t)duty : -(int16_t)duty);
  if (reported != wheelPwm[i]) {
    wheelPwm[i] = reported;
    pwmDirty = true;
  }
  int s = rev ? -speed : speed;
  if (s == 0 || duty == 0) {
    digitalWrite(w.in1, LOW);
    digitalWrite(w.in2, LOW);
    analogWrite(w.en, 0);
    return;
  }
  digitalWrite(w.in1, s > 0 ? HIGH : LOW);
  digitalWrite(w.in2, s > 0 ? LOW : HIGH);
  analogWrite(w.en, (int)duty);
}

void stopAll() {
  for (uint8_t i = 0; i < 4; i++) setWheel(i, 0, false);
}

// x = Ox, y = Oy, turn = xoay; mỗi giá trị -100..100. Giống RcCar::drive().
void drive(int x, int y, int turn) {
  int v[4];
  if (cfg.customMatrix) {
    int side = MECANUM ? x : 0;
    int rot = MECANUM ? turn : x + turn;
    for (int i = 0; i < 4; i++) v[i] = cfg.matrix[0][i] * y + cfg.matrix[1][i] * side + cfg.matrix[2][i] * rot;
  } else if (!MECANUM) {
    v[0] = v[2] = y + x + turn;   // bên trái
    v[1] = v[3] = y - x - turn;   // bên phải
  } else {
    v[0] = y + x + turn;
    v[1] = y - x - turn;
    v[2] = y - x + turn;
    v[3] = y + x - turn;
  }
  int peak = 0;
  for (int i = 0; i < 4; i++) peak = max(peak, abs(v[i]));
  for (int i = 0; i < 4; i++) {
    if (peak > 100) v[i] = (long)v[i] * 100 / peak;
    setWheel(i, v[i], false);
  }
}

// ---------------- Nút bấm: viết hành động của bạn ở đây ----------------
void onButtons(uint8_t pressed, uint8_t released, uint8_t held) {
  if (pressed & BIT_CROSS) {
    // TODO: sút banh (chạy 1 lần khi vừa nhấn ✕)
  }
  if (held & BIT_TRIANGLE) {
    // TODO: cản banh (chạy liên tục khi đang giữ △)
  }
  (void)released;
}

// ---------------- Nhận / gửi frame ----------------
void sendTelemetry() {
  uint8_t status = (failsafe ? TELEMETRY_FAILSAFE : 0) | TELEMETRY_SPEED_PWM | TELEMETRY_PWM_REPORT;
  // byte 0-1: pin (mV), 0 = chưa đo; byte 4-7: |PWM| FL FR BL BR; byte 8: bit i = bánh i lùi
  uint8_t buf[9] = {0, 0, status, lastSeq, 0, 0, 0, 0, 0};
  for (uint8_t i = 0; i < 4; i++) {
    buf[4 + i] = (uint8_t)abs(wheelPwm[i]);
    if (wheelPwm[i] < 0) buf[8] |= 1 << i;
  }
  writeFrame(bt, FRAME_TELEMETRY, buf, 9);
  pwmDirty = false;
}

void handleFrame(uint8_t type, const uint8_t* d, uint8_t len) {
  switch (type) {
    case FRAME_CONTROL:
      if (len < 4) return;
      lastSeq = d[0];
      joyY = constrain((int8_t)d[1], -100, 100);
      joyX = constrain((int8_t)d[2], -100, 100);
      flags = d[3];
      speedPwm = (len >= 5 && d[4]) ? d[4] : 255;  // 0 = không có mức (chế độ thường) -> 255
      dpad = len >= 6 ? (d[5] & 0x0F) : 0;
      lastControlMs = millis();
      break;
    case FRAME_CONFIG:
      if (decodeConfig(d, len)) {
        saveConfig();
        Serial.println(F("[CFG] Da luu cau hinh tu web"));
      }
      break;
    case FRAME_CONFIG_READ: {
      uint8_t out[CONFIG_LEN];
      encodeConfig(out);
      writeFrame(bt, FRAME_CONFIG, out, CONFIG_LEN);
      break;
    }
    case FRAME_TEST:
      if (len < 2) return;
      testWheel = d[0];
      testSpeed = (int8_t)d[1];
      lastTestMs = millis();
      break;
    case FRAME_HELLO: {
      uint8_t out[2 + sizeof(CAR_NAME)];
      out[0] = PROTOCOL_VERSION;
      out[1] = HELLO_CAP_CONFIG | HELLO_CAP_TEST;
      uint8_t n = strlen(CAR_NAME);
      memcpy(out + 2, CAR_NAME, n);
      writeFrame(bt, FRAME_HELLO, out, 2 + n);
      break;
    }
  }
}

void setup() {
  Serial.begin(115200);
  for (uint8_t i = 0; i < 4; i++) {
    pinMode(WHEELS[i].in1, OUTPUT);
    pinMode(WHEELS[i].in2, OUTPUT);
    pinMode(WHEELS[i].en, OUTPUT);
  }
  stopAll();
  loadConfig();
  bt.begin(BT_BAUD);
  Serial.print(F("[BT] Cho ket noi: "));
  Serial.println(CAR_NAME);
}

void loop() {
  unsigned long now = millis();

  while (bt.available() > 0) {
    if (parser.feed((uint8_t)bt.read())) {
      lastRxMs = now;
      handleFrame(parser.type(), parser.payload(), parser.length());
    }
  }

  // Kết nối / mất kết nối (Bluetooth Classic không báo, dựa vào việc còn nhận frame).
  bool linkUp = lastRxMs != 0 && now - lastRxMs < LINK_TIMEOUT_MS;
  if (linkUp != connected) {
    connected = linkUp;
    Serial.println(connected ? F("[BT] Da ket noi") : F("[BT] Mat ket noi"));
  }

  // Failsafe: không có CONTROL mới -> thả mọi nút, dừng xe.
  bool fs = !connected || lastControlMs == 0 || now - lastControlMs > FAILSAFE_MS;
  if (fs && !failsafe) Serial.println(F("[SAFE] Dung xe"));
  failsafe = fs;
  if (failsafe) {
    joyX = joyY = 0;
    dpad = 0;
    flags = 0;
  }

  // Nút: so với vòng trước để biết vừa nhấn / vừa thả.
  uint8_t pressed = flags & ~lastFlags, released = lastFlags & ~flags;
  lastFlags = flags;
  onButtons(pressed, released, flags);

  // Chạy thử 1 bánh (trang Động cơ trên web) có ưu tiên hơn lái.
  if (testWheel != TEST_STOP && connected && now - lastTestMs <= TEST_TIMEOUT_MS) {
    for (uint8_t i = 0; i < 4; i++) setWheel(i, i == testWheel ? testSpeed : 0, true);
  } else {
    testWheel = TEST_STOP;
    int turn = 0;
    if (MECANUM && (flags & BIT_TURN_RIGHT)) turn += cfg.turnSpeed;
    if (MECANUM && (flags & BIT_TURN_LEFT)) turn -= cfg.turnSpeed;
    if (failsafe) stopAll();
    else {
      // D-pad: mỗi nút = kéo joystick hết cỡ theo hướng đó (nút ngược nhau thì triệt tiêu).
      int x = joyX, y = joyY;
      if (dpad) {
        y = ((dpad & DPAD_UP) ? 100 : 0) - ((dpad & DPAD_DOWN) ? 100 : 0);
        x = ((dpad & DPAD_RIGHT) ? 100 : 0) - ((dpad & DPAD_LEFT) ? 100 : 0);
      }
      drive(x, y, turn);
    }
  }

  unsigned long sinceTelemetry = now - lastTelemetryMs;
  if (connected && (sinceTelemetry >= TELEMETRY_MS || (pwmDirty && sinceTelemetry >= PWM_REPORT_MIN_MS))) {
    lastTelemetryMs = now;
    sendTelemetry();
  }
}
