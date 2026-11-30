# RC Car BLE

Điều khiển xe RC dùng ESP32 qua Bluetooth bằng điện thoại.

## 📱 Cài app trên điện thoại

> **Không cần máy tính, không cần cài gì thêm** (trừ iPhone cần Bluefy). Mở link hoặc quét mã QR bằng camera điện thoại:

<p align="center">
  <a href="https://quanhuy38.github.io/NQFT/">
    <img src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=https%3A%2F%2Fquanhuy38.github.io%2FNQFT%2F" alt="QR mở app RC Car" width="220" height="220">
  </a>
</p>

<p align="center">
  <a href="https://quanhuy38.github.io/NQFT/"><img src="https://img.shields.io/badge/M%E1%BB%9E%20APP-quanhuy38.github.io%2FNQFT-4fc3f7?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Mở app"></a>
  <a href="https://github.com/quanhuy38/NQFT/releases/latest"><img src="https://img.shields.io/badge/T%E1%BA%A2I%20APK-Android-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Tải APK Android"></a>
  <a href="https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055"><img src="https://img.shields.io/badge/iPhone-c%E1%BA%A7n%20Bluefy-000000?style=for-the-badge&logo=apple&logoColor=white" alt="iPhone dùng Bluefy"></a>
</p>

Link app: **https://quanhuy38.github.io/NQFT/**

### 🍎 iPhone / iPad (iOS)

Safari trên iOS **không hỗ trợ Bluetooth cho web**, nên cần mở app bằng trình duyệt **Bluefy**.

1. **Tải trình duyệt hỗ trợ:** vào App Store, tìm và tải ứng dụng miễn phí **[Bluefy – Web BLE Browser](https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055)**.
2. **Mở app:** mở Bluefy, sao chép đường dẫn `https://quanhuy38.github.io/NQFT/` rồi dán vào thanh địa chỉ.
3. **Lưu để mở nhanh:** bấm biểu tượng **ngôi sao (☆)** trên thanh công cụ để lưu trang vào mục yêu thích (Bookmark). Lần sau mở Bluefy là vào app ngay.

🎬 Video hướng dẫn: [Cài đặt App trên iPhone / iPad](https://drive.google.com/file/d/1nbhd5tP_k0fy-E481gTJWltmOsep_mr2/view?usp=sharing)

> ⚠️ **Lưu ý:** không điều khiển được xe khi mở link bằng **Safari** hay trình duyệt có sẵn trong **Zalo, Facebook, Messenger** (các trình duyệt này chặn Bluetooth). Bắt buộc sao chép link và mở bằng **Bluefy**.

### 🤖 Android

Cài app thẳng ra màn hình chính như một ứng dụng riêng (PWA) bằng **Google Chrome**.

**Cách 1 — cài bằng Chrome (khuyên dùng):**

1. **Mở đúng trình duyệt:** mở link app bằng **Google Chrome**.
2. **Cài ra màn hình chính:** bấm **dấu ba chấm (⋮)** ở góc trên bên phải → chọn **Cài đặt và tạo lối tắt** → bấm **Cài đặt** (biểu tượng tải xuống). Chrome cũng có thể tự mời cài app, khi đó bấm **Cài đặt**.
3. **Mở app:** thoát ra màn hình chính, bấm biểu tượng **RC Car** vừa được tạo. App tự cập nhật và vẫn chạy được khi điện thoại không có mạng.

🎬 Video hướng dẫn: [Cài đặt App trên Android](https://drive.google.com/file/d/1DwXwJtCgL8ZiogNgTblMoFQdFF0w47pu/view?usp=sharing)

**Cách 2 — file APK:** bấm **Tải APK** ở trên → tải file `.apk` → mở file → cho phép *cài từ nguồn không xác định* → Cài đặt.

> ⚠️ **Lưu ý:** tuyệt đối không mở link tải app bằng trình duyệt có sẵn trong **Zalo, Facebook hay Messenger**: nút cài đặt sẽ bị ẩn và Bluetooth bị chặn. Bấm **BLUETOOTH** trong các trình duyệt đó sẽ hiện hộp thoại hỏi **mở bằng Chrome**.

### 🚗 Kết nối với xe

Sau khi mở app: bật Bluetooth trên điện thoại → bấm **BLUETOOTH** → chọn `RC-Car-XXXX`.

| Trình duyệt | Dùng được |
|---|---|
| Chrome / Edge trên Android, Windows, macOS, Linux | ✅ |
| Bluefy trên iPhone / iPad | ✅ |
| Safari, Firefox, trình duyệt trong Zalo / Facebook / Messenger | ❌ |
