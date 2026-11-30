# NQFT - Hệ thống Điều khiển Xe Robot qua Web Bluetooth (PWA)

## Phần 1: Giới thiệu và Hướng dẫn Clone Code

### 1. Giới thiệu tổng quan

**NQFT** là ứng dụng điều khiển xe robot sử dụng vi điều khiển **ESP32** qua giao thức **Web Bluetooth (BLE)**. Được xây dựng theo chuẩn **Progressive Web App (PWA)** (React, TypeScript, Vite), ứng dụng hoạt động mượt mà trên cả **Android** và **iOS**, hỗ trợ chạy hoàn toàn **Offline** (tự lưu cache sau lần mở đầu tiên) với **chi phí 0 đồng**, tích hợp đầy đủ tính năng điều khiển xe Standard/Mecanum, tùy chỉnh tốc độ PWM và cân chỉnh động cơ.

### 2. Cấu trúc thư mục dự án

```text
NQFT/
├── .github/workflows/deploy.yml   # Tự động build và deploy lên GitHub Pages
├── firmware/WUD_Tournaments/      # Mã nguồn C++ nạp cho mạch ESP32
└── web/                           # Mã nguồn ứng dụng điều khiển PWA
```

### 3. Yêu cầu môi trường & Hướng dẫn Clone Code

* **Yêu cầu cài đặt trước:** **Node.js** (v18+), **Git**, **VS Code** (và **Arduino IDE / PlatformIO** nếu cần nạp code cho ESP32).
* **Các bước tải và chạy mã nguồn trên máy tính:**

```bash
# 1. Clone kho lưu trữ về máy
git clone https://github.com/TuanNguyen-Hello/NQFT.git
cd NQFT

# 2. Cài đặt thư viện và chạy máy chủ phát triển (HTTPS nội bộ)
cd web
npm install
npm run dev
```

* **Lưu ý khi chạy thử nghiệm:** Mở trình duyệt **Google Chrome** hoặc **Microsoft Edge** *(không dùng trình duyệt tích hợp trong VS Code)*, truy cập `https://localhost:5173/`, sau đó bấm **Advanced** > **Proceed to localhost (unsafe)** để vượt qua cảnh báo chứng chỉ tự ký và vào giao diện điều khiển.

### 4. Triển khai bản cập nhật lên GitHub Pages

Mỗi khi chỉnh sửa code trong thư mục `web` và đẩy lên nhánh `main`, **GitHub Actions** sẽ tự động đóng gói và cập nhật lên đường link công khai sau khoảng 1 phút:

```bash
git add .
git commit -m "Update web controller"
git push origin main
```

---

## Phần 2: Hướng dẫn Tải và Sử dụng App (Dành cho Thí sinh)

* **Đường dẫn truy cập ứng dụng:** `https://tuannguyen-hello.github.io/NQFT/`

### 1. Cài đặt ứng dụng trên Android & iOS

* **Trên Android (Dùng Google Chrome):**
  - Đảm bảo có kết nối Internet, mở **Google Chrome** và truy cập đường dẫn `https://tuannguyen-hello.github.io/NQFT/`.
  - Bấm nút **Cài đặt ứng dụng (Install App)** trên màn hình *(hoặc dấu **3 chấm** góc trên bên phải > **Thêm vào màn hình chính**)* để đưa biểu tượng **NQFT** ra ngoài màn hình chính.
* **Trên iPhone / iPad — iOS (Dùng trình duyệt Bluefy):**
  - Lên **App Store**, tải ứng dụng miễn phí **Bluefy – Web BLE Browser** *(Safari và Chrome trên iOS không hỗ trợ Web Bluetooth)*.
  - Đảm bảo có kết nối Internet, mở **Bluefy**, nhập đường dẫn `https://tuannguyen-hello.github.io/NQFT/` vào thanh địa chỉ phía dưới và truy cập.
  - Bấm biểu tượng **Ngôi sao (Bookmark)** ở thanh dưới cùng để lưu lại trang điều khiển.

### 2. Quy trình vận hành Offline và Kết nối xe khi thi đấu

* **Chế độ Offline:** Chỉ cần truy cập đường dẫn thành công **1 lần duy nhất** khi có mạng để điện thoại lưu bộ nhớ đệm. Khi thi đấu ở nơi không có Wi-Fi/4G, thí sinh chỉ cần bật **Bluetooth** và mở lại app từ màn hình chính (Android) hoặc từ Bookmark trong Bluefy (iOS). *(Lưu ý: Không xóa cache/dữ liệu duyệt web sau khi tải).*
* **Ghép nối với xe:** Bật nguồn xe robot -> Bấm biểu tượng **Bluetooth** trên góc ứng dụng -> Cấp quyền Bluetooth -> Chọn tên thiết bị ESP32 của đội mình để điều khiển.
* **Cập nhật phiên bản mới:** Khi có bản cập nhật, thí sinh mở lại ứng dụng lúc có mạng, sau đó tắt hẳn app và mở lại 1 lần nữa để áp dụng phiên bản mới nhất.

