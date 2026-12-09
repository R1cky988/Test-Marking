# TestMarking (Android)

Ứng dụng Android hợp nhất cho giáo viên và học sinh: lớp mình tạo = Giáo viên, lớp mình tham gia = Học sinh. Ứng dụng làm việc với backend Spring Boot (`/api/v1`).

## Chức năng

**Tài khoản**
- Đăng nhập, đăng ký, xác nhận email bằng mã 6 số (gửi lại sau 60 giây).
- Token tự làm mới (`TokenAuthenticator`), phiên được lưu; hết hạn thì tự về màn đăng nhập.
- Hồ sơ cá nhân: xem và sửa thông tin, đổi ảnh đại diện (cắt ảnh trước khi tải lên), đăng xuất.

**Lớp học**
- Hai tab: Lớp tôi dạy / Lớp tôi học; tạo lớp, tham gia lớp bằng mã.
- Chi tiết lớp: bài đăng, bình luận, thành viên, danh sách bài thi.

**Bài thi**
- Tab Bài thi: danh sách bài thi theo vai trò; giáo viên tạo bài thi.
- Làm bài thi online (học sinh): đề được tải về máy khi bắt đầu, đáp án lưu cục bộ nên mất mạng vẫn làm tiếp và tự đồng bộ lại khi có mạng. Màn hình thi chặn chụp/chiếu màn hình, đếm số lần rời màn hình thi và hiển thị ngay trên màn hình.
- Quản lý bài thi (giáo viên): theo dõi thí sinh, trạng thái nộp bài, xem bài đã chấm.

**Chấm bài giấy (OMR)**
- Chụp phiếu trả lời bằng camera, tìm các marker, nắn phẳng phiếu rồi đọc các ô đã tô (xử lý bằng C++ / OpenCV qua JNI).
- Phiếu đọc được khi không có mạng; đáp án đọc xong được gửi lên server để chấm.
- Hai chế độ: giáo viên chấm cho thí sinh, học sinh tự chụp bài của mình.

**Giao diện**: xanh dương đồng bộ với web, hỗ trợ chế độ tối.

## Yêu cầu

- Android Studio (Ladybug trở lên), JDK 17+, Android SDK, NDK và CMake 3.22.1 (cài trong SDK Manager).
- OpenCV Android SDK (không đi kèm trong repo): giải nén vào thư mục `opencv/` ở gốc dự án sao cho tồn tại `opencv/sdk/native/jni`. Có thể đặt đường dẫn khác bằng tham số CMake `OpenCV_DIR`.
- Backend đang chạy (mặc định cổng 8080).

## Cách chạy

1. Mở thư mục bằng Android Studio, chờ Gradle sync.
2. Chạy backend. Emulator dùng sẵn `http://10.0.2.2:8080/api/v1/`, không cần cấu hình thêm.
3. Máy thật: điện thoại và máy chạy backend phải cùng mạng Wi-Fi, và tường lửa phải cho phép cổng 8080. Lấy IP máy chạy backend (Windows: `ipconfig`).

## Đổi địa chỉ máy chủ không cần build lại

Địa chỉ máy chủ lưu trong SharedPreferences nên đổi được ngay trong ứng dụng:

- Màn Đăng nhập: bấm dòng "Máy chủ: …" ở cuối thẻ đăng nhập.
- Tab Cá nhân: bấm nút "Máy chủ: …" phía trên nút Đăng xuất. Đổi sang máy chủ khác sẽ tự đăng xuất, vì token thuộc máy chủ cũ.

Lưu ý: Nhập đầy đủ dạng `http://192.168.1.10:8080`: giữ `http://` ở đầu và cổng ở cuối, chỉ sửa phần IP vì backend chạy ở port `8080`, nếu đổi port ở backend, phải sửa cả port trên IP. Nút "Mặc định" quay về địa chỉ cấu hình lúc build (`API_BASE_URL`). Địa chỉ có hiệu lực ngay ở request kế tiếp.

Bản build hiện cho phép HTTP không mã hoá (`usesCleartextTraffic`) để chạy trong mạng LAN khi demo. Khi triển khai thật nên dùng HTTPS và tắt cờ này.
