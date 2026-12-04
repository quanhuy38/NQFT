// mke_m15_config — tiện ích kiểm tra và cấu hình mạch MKE-M15 (JDY-33) bằng lệnh AT qua Arduino Uno / Nano.
//
// Đấu dây MKE-M15 (cáp 4P XH2.54, mạch đã có sẵn chuyển mức logic 3.3V/5V):
//   GND -> GND
//   VCC -> 5V
//   TX  -> D2  (Arduino nhận)
//   RX  -> D4  (Arduino gửi)
//
// Cách dùng:
//   1. Đảm bảo MKE-M15 CHƯA kết nối với điện thoại / máy tính (đèn LED trên mạch đang nháy).
//   2. Nạp sketch này vào Arduino, mở Serial Monitor ở tốc độ 115200 baud (chọn "Both NL & CR" hoặc "Newline").
//   3. Gõ "INFO" để xem phiên bản, tên BLE/SPP, baudrate và UUID hiện tại của mạch.
//   4. Hoặc gõ trực tiếp bất kỳ lệnh AT nào (sketch tự thêm \r\n nếu thiếu):
//        AT+NAMBRC-Car-01   -> đổi tên BLE thành RC-Car-01 (khuyến nghị khi nhiều xe thi đấu)
//        AT+NAMERC-Car-01   -> đổi tên Bluetooth Classic (SPP) thành RC-Car-01
//        AT+PIN1234         -> đặt mã PIN cho Bluetooth Classic
//        AT+BAUD4           -> 9600 (mặc định), AT+BAUD5 -> 19200, AT+BAUD6 -> 38400
//        AT+RESET           -> khởi động lại mạch để áp dụng thay đổi

#include <SoftwareSerial.h>

const uint8_t BT_RX = 2;    // nối TX của MKE-M15
const uint8_t BT_TX = 4;    // nối RX của MKE-M15
const long BT_BAUD = 9600;  // đổi thành 19200 / 38400 nếu trước đó bạn đã đổi baud của mạch

SoftwareSerial bt(BT_RX, BT_TX);
String lineBuf;

void sendAt(const char* cmd) {
  Serial.print(F(">> "));
  Serial.println(cmd);
  bt.print(cmd);
  bt.print(F("\r\n"));
  unsigned long t0 = millis();
  while (millis() - t0 < 300) {
    while (bt.available()) Serial.write(bt.read());
  }
}

void printInfo() {
  Serial.println(F("=== Doc thong tin MKE-M15 (JDY-33) ==="));
  sendAt("AT");
  sendAt("AT+VERSION");
  sendAt("AT+NAME");     // tên Bluetooth Classic (SPP)
  sendAt("AT+NAMB");     // tên BLE
  sendAt("AT+BAUD");     // 4=9600, 5=19200, 6=38400
  sendAt("AT+SVRUUID");  // mặc định FFE0
  sendAt("AT+CHRUUID");  // mặc định FFE1
  sendAt("AT+CRXUUID");  // mặc định FFE2
  Serial.println(F("=== Xong (neu trong: kiem tra lai day TX/RX va baudrate) ==="));
}

void setup() {
  Serial.begin(115200);
  bt.begin(BT_BAUD);
  delay(300);
  Serial.println(F("MKE-M15 AT Config Tool (go INFO hoac lenh AT+...)"));
  printInfo();
}

void loop() {
  // Chuyển tiếp phản hồi từ MKE-M15 lên Serial Monitor.
  while (bt.available()) {
    Serial.write(bt.read());
  }

  // Đọc từng dòng từ Serial Monitor, tự bổ sung \r\n chuẩn của JDY-33.
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\r') continue;
    if (c == '\n') {
      lineBuf.trim();
      if (lineBuf.length() > 0) {
        if (lineBuf.equalsIgnoreCase("INFO")) {
          printInfo();
        } else {
          sendAt(lineBuf.c_str());
        }
      }
      lineBuf = "";
    } else if (lineBuf.length() < 64) {
      lineBuf += c;
    }
  }
}
