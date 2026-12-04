# NQFT - Hệ thống Điều khiển Xe Robot qua Web Bluetooth (PWA)

## Phần 1: Hướng dẫn Tải và Sử dụng App (Dành cho Thí sinh)

* **Đường dẫn truy cập ứng dụng:** `https://quanhuy38.github.io/NQFT/`

### 1. Cài đặt ứng dụng trên iPhone / iPad — iOS (Dùng trình duyệt Bluefy)

Trình duyệt **Safari** mặc định trên iOS **không hỗ trợ kết nối Web Bluetooth**, vì vậy cần dùng trình duyệt trung gian **Bluefy** để chạy ứng dụng.

* **Bước 1 — Tải trình duyệt hỗ trợ:** Lên **App Store**, tìm và tải ứng dụng miễn phí **Bluefy – Web BLE Browser**.
* **Bước 2 — Truy cập ứng dụng:** Đảm bảo có kết nối Internet, mở **Bluefy**, sao chép đường dẫn `https://quanhuy38.github.io/NQFT/` và dán vào thanh địa chỉ để mở giao diện App.
* **Bước 3 — Lưu phím tắt truy cập nhanh:** Bấm biểu tượng **ngôi sao (☆)** trên thanh công cụ để lưu trang vào mục yêu thích (Bookmark), giúp mở nhanh ứng dụng trong các lần sử dụng tiếp theo.
* **Video hướng dẫn:** [Hướng dẫn tải và cài đặt App trên iPhone / iPad](https://drive.google.com/file/d/1nbhd5tP_k0fy-E481gTJWltmOsep_mr2/view?usp=sharing)

> ⚠️ **Lưu ý quan trọng:** Không thể điều khiển xe khi mở link bằng **Safari** hay trình duyệt tích hợp trong **Zalo, Facebook, Messenger** (do hệ thống chặn kết nối Bluetooth). Bắt buộc sao chép link và mở bằng ứng dụng **Bluefy**.

### 2. Cài đặt ứng dụng trên điện thoại Android (Dùng Google Chrome)

Cài ứng dụng thẳng ra màn hình chính dưới dạng ứng dụng độc lập (PWA) bằng trình duyệt chuẩn của Google.

* **Bước 1 — Mở đúng trình duyệt:** Đảm bảo có kết nối Internet, mở đường dẫn `https://quanhuy38.github.io/NQFT/` bằng **Google Chrome**.
* **Bước 2 — Cài đặt ra màn hình chính:** Bấm biểu tượng **dấu ba chấm (⋮)** ở góc trên bên phải màn hình → chọn **Cài đặt và tạo lối tắt** → bấm **Cài đặt** (biểu tượng tải xuống). *(Chrome cũng có thể tự hiện nút **Cài đặt ứng dụng**, khi đó bấm vào nút này.)*
* **Bước 3 — Khởi chạy và sử dụng:** Thoát ra màn hình chính, bấm vào biểu tượng **RC Car** vừa được tạo để sử dụng. Ứng dụng tự động cập nhật và hoạt động ổn định ngay cả khi thiết bị không có kết nối mạng.
* **Video hướng dẫn:** [Hướng dẫn tải và cài đặt App trên Android](https://drive.google.com/file/d/1DwXwJtCgL8ZiogNgTblMoFQdFF0w47pu/view?usp=sharing)

> ⚠️ **Lưu ý quan trọng:** Tuyệt đối không mở đường dẫn tải App trực tiếp qua trình duyệt tích hợp sẵn của **Zalo, Facebook hay Messenger** để tránh tình trạng bị ẩn mất nút cài đặt.

### 3. Quy trình vận hành Offline và Kết nối xe khi thi đấu

* **Chế độ Offline:** Chỉ cần truy cập đường dẫn thành công **1 lần duy nhất** khi có mạng để điện thoại lưu bộ nhớ đệm. Khi thi đấu ở nơi không có Wi-Fi/4G, thí sinh chỉ cần bật **Bluetooth** và mở lại app từ màn hình chính (Android) hoặc từ Bookmark trong Bluefy (iOS). *(Lưu ý: Không xóa cache/dữ liệu duyệt web sau khi tải).*
* **Ghép nối với xe:** Bật nguồn xe robot -> Bấm biểu tượng **Bluetooth** trên góc ứng dụng -> Cấp quyền Bluetooth -> Chọn tên xe của đội mình (`RC-Car-XXXX` cho ESP32 / MKE-M15 đã đổi tên, hoặc `JDY-33-BLE`) để điều khiển. *(Nếu dùng chế độ Bluetooth Classic với HC-05 / MKE-M15 SPP, vào **Cài đặt → Kiểu kết nối → Bluetooth Classic** và ghép đôi trong Cài đặt Bluetooth của máy trước.)*
* **Cập nhật phiên bản mới:** Khi có bản cập nhật, thí sinh mở lại ứng dụng lúc có mạng, sau đó tắt hẳn app và mở lại 1 lần nữa để áp dụng phiên bản mới nhất.
