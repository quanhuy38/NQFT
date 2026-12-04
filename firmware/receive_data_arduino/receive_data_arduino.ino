// receive_data_arduino — khung nhận dữ liệu gói CONTROL từ web gamepad NQFT
// cho Arduino Uno / Nano + module Bluetooth UART cắm thẳng vào chân D0 (RX) / D1 (TX):
//   - MKE-M15 (JDY-33): hỗ trợ CẢ BLE (JDY-33-BLE, không cần pair, chạy được iPhone)
//     lẫn Bluetooth Classic (JDY-33-SPP, cần pair PIN 1234).
//   - HC-05 / HC-06: Bluetooth Classic (cần pair PIN 1234 hoặc 0000).
// Không cần thư viện ngoài: dùng thẳng Serial phần cứng (D0/D1) + WUD_SerialLink.h cùng thư mục.
//
// Gói CONTROL: web gửi 30 lần/giây, 6 byte [seq, y, x, flags, speedPwm, dpad].
// updateCar() giải mã gói vào biến d (kiểu CarData, giống bản ESP32 WUD_Tournaments):
//   d.seq       : byte 0, số thứ tự gói 0..255
//   d.y         : byte 1, joystick dọc  -100..100 (dương = LÊN)
//   d.x         : byte 2, joystick ngang -100..100 (dương = PHẢI)
//   d.buttons   : byte 3 (8 nút, bit 0..7) + byte 5 (D-pad, bit 8..11)
//   d.speedPwm  : byte 4, PWM mức tốc độ (chỉ chế độ TEST; thường = 255)
//   d.pressed   : nút vừa nhấn trong lần updateCar() này
//   d.released  : nút vừa thả trong lần updateCar() này
//   d.changed   : true nếu x, y hoặc nút khác vòng trước
//
// ---------------- Đấu dây (dùng thẳng D0 / D1) ----------------
//   VCC -> 5V      GND -> GND
//   TX (module) -> D0 (RX của Arduino)
//   RX (module) -> D1 (TX của Arduino)
//     - Với MKE-M15 (JDY-33 MakerEdu): có sẵn chuyển mức 3.3V/5V -> cắm thẳng D0/D1.
//     - Với HC-05 / HC-06 / JDY-33 trần: chân RX module qua cầu phân áp D1 -- 1kΩ --+-- RX ; +-- 2kΩ -- GND.
//
// LƯU Ý QUAN TRỌNG KHI DÙNG D0 / D1:
//   1. RÚT module Bluetooth ra khỏi D0/D1 (hoặc gạt công tắc UART nếu dùng shield) trước khi bấm Upload,
//      nạp code xong mới cắm lại.
//   2. Mở Serial Monitor ở đúng 9600 baud (trùng baud của module Bluetooth) để xem dữ liệu nhận được.
//      (Sketch không gửi ngược gói nhị phân HELLO/TELEMETRY để Serial Monitor luôn sạch chữ;
//      lúc bấm Connect trên web sẽ chờ ~2,4 giây rồi vào kết nối bình thường.)
//   3. LED_BUILTIN (chân 13) sáng khi đang nhận lệnh từ web, tắt khi mất kết nối / failsafe.
//
// Trên web:
//   - Cách 1 (khuyến nghị cho MKE-M15): Cài đặt -> Kiểu kết nối -> BLE -> BLUETOOTH -> chọn JDY-33-BLE.
//   - Cách 2 (Classic SPP cho HC-05 / MKE-M15): Cài đặt -> Kiểu kết nối -> Bluetooth Classic,
//     pair module trước (PIN 1234 / 0000), rồi bấm BLUETOOTH -> Scan.

#include "WUD_SerialLink.h"

// ---------------- Cấu hình (sửa theo xe của bạn) ----------------
const long BT_BAUD = 9600;         // mặc định 9600 (MKE-M15 / JDY-33 / HC-05); mở Serial Monitor cùng baud này
const char CAR_CODE[] = "UNO1";    // đúng 4 ký tự -> BLE: RC-Car-UNO1, SPP: RC-Car-UNO1-SPP

// ---------------- Hằng số nút bấm (giống WUD_Tournaments) ----------------
const uint16_t BTN_FUNC1      = 1u << 0;
const uint16_t BTN_FUNC2      = 1u << 1;
const uint16_t BTN_SQUARE     = 1u << 2;
const uint16_t BTN_CIRCLE     = 1u << 3;
const uint16_t BTN_TRIANGLE   = 1u << 4;
const uint16_t BTN_CROSS      = 1u << 5;
const uint16_t BTN_TURN_LEFT  = 1u << 6;
const uint16_t BTN_TURN_RIGHT = 1u << 7;
const uint16_t BTN_UP         = 1u << 8;   // D-pad (byte 5, bit 0..3)
const uint16_t BTN_DOWN       = 1u << 9;
const uint16_t BTN_LEFT       = 1u << 10;
const uint16_t BTN_RIGHT      = 1u << 11;

const unsigned long FAILSAFE_MS     = 500;   // quá 500 ms không có CONTROL -> thả nút, x = y = 0
const unsigned long LINK_TIMEOUT_MS = 1500;  // quá 1500 ms không có frame -> mất kết nối

struct CarData {
  bool connected = false;
  bool failsafe = true;
  uint8_t seq = 0;
  int8_t y = 0;
  int8_t x = 0;
  uint16_t buttons = 0;
  uint16_t pressed = 0;
  uint16_t released = 0;
  uint8_t speedPwm = 255;
  bool changed = false;

  bool isPressed(uint16_t bit) const   { return (buttons & bit) != 0; }
  bool wasPressed(uint16_t bit) const  { return (pressed & bit) != 0; }
  bool wasReleased(uint16_t bit) const { return (released & bit) != 0; }
};

FrameParser parser;
CarData d;

// Bộ đệm gói CONTROL vừa nhận + mốc thời gian cho failsafe.
uint8_t pendingSeq = 0, pendingSpeedPwm = 255;
int8_t pendingX = 0, pendingY = 0;
uint16_t pendingButtons = 0;
bool hasControl = false;
unsigned long lastControlMs = 0, lastRxMs = 0;

void handleFrame(uint8_t type, const uint8_t* p, uint8_t len, unsigned long now) {
  if (type != FRAME_CONTROL || len < 4) return;
  pendingSeq = p[0];
  pendingY = constrain((int8_t)p[1], -100, 100);
  pendingX = constrain((int8_t)p[2], -100, 100);
  uint16_t dpad = len >= 6 ? (uint16_t)(p[5] & 0x0F) : 0;
  pendingButtons = (uint16_t)p[3] | (dpad << 8);
  pendingSpeedPwm = (len >= 5 && p[4]) ? p[4] : 255;
  lastControlMs = now;
  hasControl = true;
}

void updateCar() {
  unsigned long now = millis();
  int8_t oldX = d.x, oldY = d.y;
  uint16_t oldButtons = d.buttons;

  while (Serial.available() > 0) {
    if (parser.feed((uint8_t)Serial.read())) {
      lastRxMs = now;
      handleFrame(parser.type(), parser.payload(), parser.length(), now);
    }
  }

  bool linkUp = lastRxMs != 0 && now - lastRxMs < LINK_TIMEOUT_MS;
  if (linkUp != d.connected) {
    d.connected = linkUp;
    Serial.println(d.connected ? F("[BT] Da ket noi") : F("[BT] Mat ket noi"));
  }

  bool fs = !d.connected || !hasControl || now - lastControlMs > FAILSAFE_MS;
  if (fs != d.failsafe) {
    d.failsafe = fs;
    if (d.failsafe) Serial.println(F("[SAFE] Mat lenh -> tha nut, x = y = 0"));
  }

  if (d.failsafe) {
    d.x = 0;
    d.y = 0;
    d.buttons = 0;
  } else {
    d.seq = pendingSeq;
    d.x = pendingX;
    d.y = pendingY;
    d.buttons = pendingButtons;
    d.speedPwm = pendingSpeedPwm;
  }

  digitalWrite(LED_BUILTIN, (!d.failsafe && d.connected) ? HIGH : LOW);

  d.pressed = d.buttons & ~oldButtons;
  d.released = oldButtons & ~d.buttons;
  d.changed = (d.x != oldX) || (d.y != oldY) || (d.buttons != oldButtons);
}

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  Serial.begin(BT_BAUD);
  setMkeName(Serial, CAR_CODE);  // 4 ký tự -> BLE: RC-Car-UNO1, SPP: RC-Car-UNO1-SPP
  Serial.println(F("Dang cho web ket noi (D0/D1, 9600 baud)..."));
}

void loop() {
  updateCar();  // nhận gói CONTROL mới vào biến d

  // Chỉ in khi joystick hoặc nút thay đổi, để Serial Monitor không bị tràn chữ.
  bool in = d.changed;
  if (in) Serial.println(F("-----"));

  // ----- Joystick -----
  int y = d.y;
  int x = d.x;
  if (in) {
    Serial.print(F("Joystick: x = "));
    Serial.print(x);
    Serial.print(F(", y = "));
    Serial.println(y);
  }

  // Mỗi nút có 3 cách đọc; bỏ dấu // ở dòng muốn dùng:
  //   d.isPressed(nút)   : true SUỐT lúc giữ       (chạy, xoay...)
  //   d.wasPressed(nút)  : true ĐÚNG 1 vòng loop() lúc vừa nhấn (sút, đổi chế độ...)
  //   d.wasReleased(nút) : true ĐÚNG 1 vòng loop() lúc vừa thả

  // ----- 8 nút -----
  if (d.isPressed(BTN_FUNC1))      { if (in) Serial.println(F("Nut FUNC1")); }
  // if (d.wasPressed(BTN_FUNC1))      { Serial.println(F("Vua nhan FUNC1")); }
  // if (d.wasReleased(BTN_FUNC1))     { Serial.println(F("Vua tha FUNC1")); }
  if (d.isPressed(BTN_FUNC2))      { if (in) Serial.println(F("Nut FUNC2")); }
  // if (d.wasPressed(BTN_FUNC2))      { Serial.println(F("Vua nhan FUNC2")); }
  // if (d.wasReleased(BTN_FUNC2))     { Serial.println(F("Vua tha FUNC2")); }
  if (d.isPressed(BTN_SQUARE))     { if (in) Serial.println(F("Nut SQUARE")); }
  // if (d.wasPressed(BTN_SQUARE))     { Serial.println(F("Vua nhan SQUARE")); }
  // if (d.wasReleased(BTN_SQUARE))    { Serial.println(F("Vua tha SQUARE")); }
  if (d.isPressed(BTN_CIRCLE))     { if (in) Serial.println(F("Nut CIRCLE")); }
  // if (d.wasPressed(BTN_CIRCLE))     { Serial.println(F("Vua nhan CIRCLE")); }
  // if (d.wasReleased(BTN_CIRCLE))    { Serial.println(F("Vua tha CIRCLE")); }
  if (d.isPressed(BTN_TRIANGLE))   { if (in) Serial.println(F("Nut TRIANGLE")); }
  // if (d.wasPressed(BTN_TRIANGLE))   { Serial.println(F("Vua nhan TRIANGLE")); }
  // if (d.wasReleased(BTN_TRIANGLE))  { Serial.println(F("Vua tha TRIANGLE")); }
  if (d.isPressed(BTN_CROSS))      { if (in) Serial.println(F("Nut CROSS")); }
  // if (d.wasPressed(BTN_CROSS))      { Serial.println(F("Vua nhan CROSS")); }
  // if (d.wasReleased(BTN_CROSS))     { Serial.println(F("Vua tha CROSS")); }
  if (d.isPressed(BTN_TURN_LEFT))  { if (in) Serial.println(F("Nut TURN_LEFT")); }
  // if (d.wasPressed(BTN_TURN_LEFT))  { Serial.println(F("Vua nhan TURN_LEFT")); }
  // if (d.wasReleased(BTN_TURN_LEFT)) { Serial.println(F("Vua tha TURN_LEFT")); }
  if (d.isPressed(BTN_TURN_RIGHT)) { if (in) Serial.println(F("Nut TURN_RIGHT")); }
  // if (d.wasPressed(BTN_TURN_RIGHT)) { Serial.println(F("Vua nhan TURN_RIGHT")); }
  // if (d.wasReleased(BTN_TURN_RIGHT)){ Serial.println(F("Vua tha TURN_RIGHT")); }

  // ----- D-pad -----
  if (d.isPressed(BTN_UP))    { if (in) Serial.println(F("Nut UP")); }
  // if (d.wasPressed(BTN_UP))    { Serial.println(F("Vua nhan UP")); }
  // if (d.wasReleased(BTN_UP))   { Serial.println(F("Vua tha UP")); }
  if (d.isPressed(BTN_DOWN))  { if (in) Serial.println(F("Nut DOWN")); }
  // if (d.wasPressed(BTN_DOWN))  { Serial.println(F("Vua nhan DOWN")); }
  // if (d.wasReleased(BTN_DOWN)) { Serial.println(F("Vua tha DOWN")); }
  if (d.isPressed(BTN_LEFT))  { if (in) Serial.println(F("Nut LEFT")); }
  // if (d.wasPressed(BTN_LEFT))  { Serial.println(F("Vua nhan LEFT")); }
  // if (d.wasReleased(BTN_LEFT)) { Serial.println(F("Vua tha LEFT")); }
  if (d.isPressed(BTN_RIGHT)) { if (in) Serial.println(F("Nut RIGHT")); }
  // if (d.wasPressed(BTN_RIGHT)) { Serial.println(F("Vua nhan RIGHT")); }
  // if (d.wasReleased(BTN_RIGHT)){ Serial.println(F("Vua tha RIGHT")); }

  // ----- Mức tốc độ -----
  uint8_t speedPwm = d.speedPwm;
  if (in) {
    Serial.print(F("Muc toc do: PWM "));
    Serial.println(speedPwm);
  }
}
