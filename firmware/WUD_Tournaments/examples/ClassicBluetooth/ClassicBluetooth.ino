// ClassicBluetooth — giống StandardDrive nhưng kết nối qua module Bluetooth Classic
// (HC-05, HC-06, JDY-33...) nối vào UART của ESP32, KHÔNG dùng BLE.
//
// Trên web: Cài đặt -> Kiểu kết nối -> Bluetooth Classic. Ghép đôi (pair) module trong cài đặt
// Bluetooth của điện thoại / máy tính trước (mã PIN thường 1234 hoặc 0000), rồi bấm BLUETOOTH -> Scan.
// Chạy trên Chrome máy tính và Chrome Android bản mới. iPhone không hỗ trợ Bluetooth Classic trên web.
//
// Yêu cầu: thư viện WUD_Tournaments 0.4.0 trở lên.
//
// Đấu dây module (HC-05 / JDY-33 chạy logic 3.3 V, nối thẳng ESP32 được):
//   Module VCC -> 5V (HC-05 có ổn áp) hoặc 3V3 (JDY-33)
//   Module GND -> GND
//   Module TX  -> GPIO 4   (ESP32 nhận, RX_PIN)
//   Module RX  -> GPIO 5   (ESP32 gửi,  TX_PIN)
// Baud: HC-05 / JDY-33 mặc định 9600. Đã đổi bằng lệnh AT thì sửa BAUD bên dưới cho khớp.
//
// Đấu dây bánh giống ví dụ StandardDrive:
//   Bánh   IN1  IN2  PWM(EN)
//   FL     32   33   25
//   FR     26   27   14
//   BL     16   17   13
//   BR     18   19   23

#include <WUD_Tournaments.h>

const int RX_PIN = 4;         // nối TX của module
const int TX_PIN = 5;         // nối RX của module
const uint32_t BAUD = 9600;   // baud của module

void setup() {
  Serial.begin(115200);       // Serial (USB) vẫn dùng để in log
  Car.setName("AA11");        // tên gửi về web: RC-Car-AA11 (tên Bluetooth thật do module đặt, đổi bằng lệnh AT)

  Car.wheelFL(32, 33, 25, false);
  Car.wheelFR(26, 27, 14, true);
  Car.wheelBL(16, 17, 13, false);
  Car.wheelBR(18, 19, 23, true);
  Car.setDriveType(WUD_STD);

  // Thay cho Car.begin(): dùng module Bluetooth Classic trên Serial2.
  if (!Car.beginSerial(Serial2, RX_PIN, TX_PIN, BAUD)) {
    Serial.println("Khoi dong that bai, sua code theo dong loi o tren roi nap lai.");
  }
}

void loop() {
  Car.update();            // đọc dữ liệu từ module, failsafe, gửi telemetry
  Car.driveFromRemote();   // lái theo joystick + nút quẹo, tự dừng khi mất kết nối

  if (Car.CROSS.wasPressed()) {
    // TODO: sút
  }
}
