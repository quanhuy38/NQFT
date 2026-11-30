// ReceiveData — kết nối Bluetooth với web gamepad NQFT và IN RA TOÀN BỘ dữ liệu nhận được.
// Không điều khiển động cơ: đây là chỗ bắt đầu để bạn tự viết phần chạy xe.
//
// Mọi dữ liệu nằm trong 1 class: WUD_Data, đọc bằng   const WUD_Data& d = Car.data();
// Mở Serial Monitor ở 115200 baud để xem.
//
// Yêu cầu: thư viện WUD_Tournaments 0.6.0 trở lên, board ESP32.
//
// Chọn kiểu Bluetooth ở USE_CLASSIC bên dưới (và chọn giống vậy trên web: Cài đặt -> Kiểu kết nối):
//   false = BLE có sẵn trong ESP32 (mặc định)
//   true  = module Bluetooth Classic HC-05 / JDY-33 nối vào UART:
//             module TX -> GPIO 16 (RX_PIN),  module RX -> GPIO 17 (TX_PIN),  VCC, GND

#include <WUD_Tournaments.h>

const bool USE_CLASSIC = false;
const int RX_PIN = 16;          // chỉ dùng khi USE_CLASSIC = true
const int TX_PIN = 17;
const uint32_t BAUD = 9600;     // baud của module HC-05 / JDY-33

const char* const WHEEL_NAMES[4] = {"FL", "FR", "BL", "BR"};

// In tên các nút có bit = 1 trong mask, ví dụ 0x30 -> "TRIANGLE CROSS".
void printButtons(uint8_t mask) {
  if (mask == 0) {
    Serial.print("-");
    return;
  }
  for (uint8_t i = 0; i < 8; i++) {
    if (mask & (1 << i)) {
      Serial.print(WUD_Data::buttonName(i));
      Serial.print(" ");
    }
  }
}

// Hướng đọc từ x, y (web chỉ gửi 0 hoặc ±100).
const char* direction(int8_t x, int8_t y) {
  if (y > 0 && x > 0) return "CHEO TRUOC-PHAI";
  if (y > 0 && x < 0) return "CHEO TRUOC-TRAI";
  if (y < 0 && x > 0) return "CHEO SAU-PHAI";
  if (y < 0 && x < 0) return "CHEO SAU-TRAI";
  if (y > 0) return "LEN";
  if (y < 0) return "XUONG";
  if (x > 0) return "PHAI";
  if (x < 0) return "TRAI";
  return "DUNG YEN";
}

// In TẤT CẢ các trường của WUD_Data.
void printAll(const WUD_Data& d) {
  Serial.println("================ WUD_Data ================");

  // --- Kết nối ---
  Serial.printf("connected    = %d   (%s)\n", d.connected, d.classic ? "Bluetooth Classic" : "BLE");
  Serial.printf("failsafe     = %d   (1 = mat lenh qua 500 ms -> nen dung xe)\n", d.failsafe);
  Serial.printf("packets      = %lu  (so goi CONTROL da nhan)\n", (unsigned long)d.packets);
  Serial.printf("lastPacketMs = %lu  (cach day %lu ms)\n", (unsigned long)d.lastPacketMs,
                d.lastPacketMs ? (unsigned long)(millis() - d.lastPacketMs) : 0UL);

  // --- Gói CONTROL ---
  Serial.printf("seq          = %u\n", d.seq);
  Serial.printf("y            = %d   (+100 LEN, -100 XUONG)\n", d.y);
  Serial.printf("x            = %d   (+100 PHAI, -100 TRAI)\n", d.x);
  Serial.printf("huong        = %s\n", direction(d.x, d.y));
  Serial.printf("speedPwm     = %u   (Cham 140 / Vua 200 / Nhanh 255)\n", d.speedPwm);
  Serial.printf("buttons      = 0x%02X  dang giu: ", d.buttons);
  printButtons(d.buttons);
  Serial.printf("\npressed      = 0x%02X  vua nhan: ", d.pressed);
  printButtons(d.pressed);
  Serial.printf("\nreleased     = 0x%02X  vua tha:  ", d.released);
  printButtons(d.released);
  Serial.printf("\nchanged      = %d\n", d.changed);

  // --- Ô CONFIG (nút "Lưu vào xe" trên web) ---
  const WUD_Config& c = d.config;
  Serial.printf("config.trim  = FL %u%%  FR %u%%  BL %u%%  BR %u%%\n", c.trim[0], c.trim[1], c.trim[2], c.trim[3]);
  Serial.printf("config.minPwm     = %u\n", c.minPwm);
  Serial.printf("config.invertMask = 0x%X  (dao chieu:", c.invertMask);
  for (int i = 0; i < 4; i++) {
    if (c.invertMask & (1 << i)) Serial.printf(" %s", WHEEL_NAMES[i]);
  }
  Serial.printf(")\nconfig.turnSpeed  = %u%%\n", c.turnSpeed);
  Serial.printf("config.customMatrix = %d\n", c.customMatrix);
  const char* const AXES[3] = {"Tien ", "Ngang", "Xoay "};
  for (int a = 0; a < 3; a++) {
    Serial.printf("config.matrix %s: FL %+d  FR %+d  BL %+d  BR %+d\n", AXES[a], c.matrix[a][0], c.matrix[a][1],
                  c.matrix[a][2], c.matrix[a][3]);
  }
  Serial.printf("configChanged = %d\n", d.configChanged);

  // --- Gói TEST (nút KIỂM TRA ở trang Động cơ) ---
  if (d.testActive) {
    Serial.printf("test         = DANG THU banh %s, toc do %d\n", WHEEL_NAMES[d.testWheel], d.testSpeed);
  } else {
    Serial.println("test         = khong");
  }
  Serial.println();
}

void setup() {
  Serial.begin(115200);
  Car.setName("AA11");   // tên trên web: RC-Car-AA11

  // DebugMode = 0: thư viện không tự in [CMD] / [BTN], để chỉ thấy bảng của ví dụ này.
  bool ok = USE_CLASSIC ? Car.beginSerial(Serial2, RX_PIN, TX_PIN, BAUD, 0) : Car.begin(0);
  if (!ok) Serial.println("Khoi dong Bluetooth that bai.");
}

void loop() {
  Car.update();                       // bắt buộc gọi đầu mỗi vòng loop()
  const WUD_Data& d = Car.data();     // toàn bộ dữ liệu nhận được

  // In lại toàn bộ khi có gì đó đổi; ngoài ra cứ 3 giây in 1 lần để thấy trạng thái hiện tại.
  // (Không in mỗi vòng: loop() chạy hàng nghìn lần/giây, web gửi 30 gói/giây.)
  static bool lastConnected = false;
  static bool lastTest = false;
  static int8_t lastTestWheel = -1;
  static uint8_t lastPwm = 0;
  static uint32_t lastPrintMs = 0;

  bool somethingChanged = d.changed || d.configChanged || d.connected != lastConnected ||
                          d.testActive != lastTest || (int8_t)d.testWheel != lastTestWheel ||
                          d.speedPwm != lastPwm;
  if (somethingChanged || millis() - lastPrintMs >= 3000) {
    printAll(d);
    lastPrintMs = millis();
  }
  lastConnected = d.connected;
  lastTest = d.testActive;
  lastTestWheel = (int8_t)d.testWheel;
  lastPwm = d.speedPwm;

  // TỪ ĐÂY: tự viết phần chạy xe bằng d.x, d.y, d.speedPwm, d.wasPressed(WUD_BIT_CROSS) ...
  // Nhớ dừng động cơ khi d.failsafe = true hoặc d.connected = false.
  //
  // Sau khi đặt PWM cho động cơ, báo lại cho web để hiện ở ô FL / FR / RL / RR (-255..255, âm = lùi):
  //   Car.reportPwm(pwmFL, pwmFR, pwmBL, pwmBR);
  // Ví dụ này không chạy động cơ nên không gọi -> web hiện "—".
}
