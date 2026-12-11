# Đồng bộ web với bảng SQL Server cũ

Tài liệu ghi lại đợt tích hợp SQL Server tháng 11/2026. Xem [README backend](./README.md) để chạy bản ASP.NET Core hiện tại và áp dụng migration.

Cập nhật 17/11/2026. Web mặc định đã nối API và đọc/ghi trực tiếp dữ liệu cũ trong `SmartClassroom.dbo` trên `.\SQLEXPRESS`. Không sao chép các tài sản/tài khoản cũ sang `app.assets` hoặc `app.users` để làm nguồn thứ hai.

## Ánh xạ hiện hành

| Bảng cũ | Chức năng trên web | Dữ liệu bổ sung khi cần |
|---|---|---|
| TaiKhoan | Đăng nhập, vai trò, khóa và mật khẩu tài khoản | Phiên, CSRF, yêu cầu đổi mật khẩu sau cấp lại |
| NhanVien | Hồ sơ công tác, liên hệ, nhân viên nhận bảo trì | Hồ sơ không có tài khoản vẫn được giữ; có thể cấp tài khoản từ web |
| ThietBi | Mã, tên, loại, phòng, NCC, số lượng, tình trạng | Serial trong metadata; khả dụng trừ các đơn vị đang mượn |
| PhongHoc | Phòng, tên, vị trí, sức chứa | Tòa, tầng, trạng thái phòng nếu có |
| LoaiThietBi | Loại thiết bị, tên, mô tả | Mã viết tắt, đơn vị, bảo hành, trạng thái ngừng |
| NhaCungCap | Nhà cung cấp, liên hệ và trạng thái hợp tác | Cùng đối tác được chọn làm đơn vị sửa chữa |
| MuonTra | Yêu cầu, duyệt, bàn giao, trả và quá hạn | Nhóm nhiều dòng thành một phiếu, ID người mượn và thời điểm chính xác của thao tác mới |
| BaoTri | Yêu cầu, sửa nội bộ/gửi ngoài và kết quả | Hướng xử lý, đơn vị ngoài, người gửi, giao nhận, kết quả, lịch sử |
| ThongBao | Thông báo cũ theo đối tượng và thông báo nghiệp vụ mới | Người nhận cụ thể, liên kết phiếu, trạng thái đọc theo từng người |
| NhanVien_PhongHoc | Giữ nguyên các phân công phòng đang có | Chưa có màn hình chỉnh quy trình phân công này |

Các bảng `app.workspace_*` chứa phần bổ sung mà cấu trúc cũ chưa có: metadata, phiên đăng nhập, đánh dấu đọc, nhật ký, khóa idempotency và giới hạn đăng nhập. Các bảng API `app.assets/users/...` tạo ở giai đoạn trước được giữ nguyên nhưng **không dùng làm dữ liệu của web hiện tại**. Không có trigger sao chép hai bộ bảng.

## Sử dụng

Mở http://127.0.0.1:5173/#/login. Dùng tài khoản cũ, ví dụ `admin`, `nvien.hoa`, `gv.hanh`, với **mật khẩu cũ trong hệ thống của bạn**. Mật khẩu bootstrap/demo trong `.env` từ lần triển khai trước không thay thế mật khẩu TaiKhoan cũ. Backend hỗ trợ bcrypt hiện có và scrypt; không tự đặt lại mật khẩu hoặc tạo tài khoản mẫu trong dbo.

- Sửa thiết bị/phòng/danh mục trên web rồi lưu sẽ cập nhật đúng hàng ở bảng cũ.
- Thay đổi cột dữ liệu gốc bằng SSMS sẽ xuất hiện khi nhấn **Làm mới**, tải lại trang hoặc lần đồng bộ định kỳ (15 giây). Không tự cập nhật nền khi đang nhập liệu trong hộp thoại.
- Biểu mẫu chỉ đóng sau khi API lưu thành công. Lỗi mạng/máy chủ giữ lại nội dung và báo chưa lưu. Xung đột dữ liệu trả 409; đóng biểu mẫu, làm mới rồi mở lại để đối chiếu, tránh ghi đè bản mới.
- Backend kiểm tra vai trò và người sở hữu phiếu theo phiên, không lấy danh tính từ dữ liệu client. Cookie HttpOnly, CSRF, idempotency và giao dịch SQL bảo vệ thao tác.

Kiểm tra bằng SSMS:

```sql
SELECT MaThietBi,TenThietBi,SoLuong,TrangThai FROM dbo.ThietBi;
SELECT MaMuonTra,MaThietBi,NguoiMuon,TrangThai FROM dbo.MuonTra;
SELECT MaBaoTri,MaThietBi,TrangThai,ChiPhi FROM dbo.BaoTri;
SELECT MaTK,TenDangNhap,HoTen,VaiTro,TrangThai FROM dbo.TaiKhoan;
```

Không xuất mật khẩu hoặc chia sẻ `.env`. Mật khẩu chỉ đổi khi người dùng thực hiện chức năng đổi mật khẩu, hoặc admin chủ động cấp lại từ trang nhân sự.

## Khác biệt dữ liệu được giữ đúng

- Dữ liệu thật hiện có **8 mã thiết bị, tổng số lượng 60**, 4 phòng, 4 loại, 3 NCC, 4 phiếu mượn, 4 bảo trì và 3 tài khoản. Số lượng 25 máy tính không bị đổi thành một tài sản vật lý hoặc tự tách thành 25 mã mới.
- Mỗi mã được chọn khi mượn tương ứng **1 đơn vị**. Một mã số lượng 25 có thể có nhiều phiếu đang mượn tới giới hạn khả dụng. Chưa có ô nhập số đơn vị tùy ý cho một mã trong cùng phiếu.
- Bảng cũ dùng một tình trạng cho cả mã thiết bị. Trả hỏng/bảo trì sẽ tạm chặn cả mã đó để kiểm tra; chưa quản lý tình trạng riêng từng đơn vị trong một lô. Số lượng gốc được giữ nguyên.
- Một phiếu mới nhiều thiết bị được ghi thành nhiều dòng `MuonTra`, nhóm bằng metadata. Các mã `MT001`... cũ không bị đổi hoặc tạo bản sao.
- Trạng thái cũ “Quá hạn” hiển thị như phiếu đang mượn kèm cảnh báo quá hạn, dựa vào hạn trả. “Đã trả”/“Hoàn thành” được đổi nhãn phù hợp trên giao diện, không sửa trạng thái hàng cũ chỉ vì mở trang.
- Hồ sơ cũ chỉ có ngày không được tự bịa thời điểm bàn giao, người thao tác hoặc lịch sử sửa. Hạn trả chỉ có ngày được hiểu tới cuối ngày theo UTC+7. Báo cáo theo dấu bàn giao chỉ có dữ liệu khi có dấu mốc đó; dùng ngày nhận dự kiến để xem hồ sơ cũ.
- Chủ phiếu cũ được gắn một lần khi tên người mượn trùng duy nhất tài khoản cũ. Không xác định được thì để chưa liên kết, vẫn hiện tên gốc cho quản lý. Tạo hồ sơ mới trùng tên không tự chiếm lịch sử cũ; đổi tên hồ sơ không sửa tên lịch sử hoặc mất quyền sở hữu đã liên kết.
- Thông báo chung giữ nguyên đối tượng trong ThongBao; mỗi tài khoản có trạng thái đọc riêng. Thông báo cá nhân mới chỉ trả cho người liên quan.

## Thay đổi CSDL khi bật chế độ bảng cũ

`SQL_LEGACY_MODE=true`, `SQL_LEGACY_SCHEMA=dbo`. Migration `002_workspace_support.sql` thêm các bảng hỗ trợ trong schema `app`. Khởi tạo legacy mở rộng CHECK trạng thái của MuonTra/BaoTri/ThietBi để nhận hủy phiếu, chờ tiếp nhận, trả một phần và ngừng sử dụng; giữ mọi trạng thái hợp lệ trước đó. Thao tác này nằm trong transaction, không xóa bảng hoặc hàng và không thay đổi khóa/mã gốc.

Đã so sánh fingerprint **toàn bộ hàng** của 10 bảng nghiệp vụ cũ trước/sau khởi tạo, gồm cả mật khẩu ở dạng hash trong so sánh nội bộ: không có hàng hay giá trị cũ bị thay đổi. Không in mật khẩu/hash ra log. Các hồ sơ bổ sung chỉ được tạo khi có thao tác thật trên web; không seed dữ liệu minh họa vào dbo.

## Chạy và kiểm thử

```powershell
# Backend, Windows Authentication bằng tài khoản Windows có quyền vào CSDL
cd C:\smart-classroom\backend
npm ci
npm run migrate
npm run dev

# Terminal khác
cd C:\smart-classroom\frontend
npm ci --cache C:\smart-classroom\.npm-cache
npm run dev -- --port 5173
```

Không chạy `npm run seed` trong chế độ bảng cũ; lệnh chủ động từ chối để bảo vệ tài khoản hiện có. Demo frontend chỉ được bật rõ ràng bằng `VITE_DATA_MODE=demo`; khi API lỗi, web không tự chuyển sang dữ liệu mẫu.

```powershell
# Backend
npm test
npm run test:web
npm audit --omit=dev

# Frontend
npm test
npm run build
```

Kết quả: **26/26 kiểm thử backend**, **30/30 kiểm thử domain frontend**, **3/3 kiểm thử trình duyệt** đạt. Bộ test bảng cũ tạo schema riêng, sao chép cấu trúc/khóa/ràng buộc, dùng tài khoản và dữ liệu fixture; không ghi dữ liệu thử vào dbo thật. Đã kiểm tra lưu từ web sang ThietBi và đọc thay đổi SQL trở lại, giao dịch đồng thời, đổi mật khẩu, quyền chéo, mượn/trả, bảo trì và màn hình 390px/1440px. File/schema test được giữ nguyên, không tự xóa theo yêu cầu chủ dự án.

Frontend hiện có báo cáo/CSV từ snapshot đã lọc quyền; AI vẫn là trợ lý theo kịch bản trên dữ liệu đang hiển thị, chưa gọi mô hình AI thật. Chưa đo tải production, chưa có quản lý từng đơn vị hỏng trong lô hoặc chỉnh phân công NhanVien_PhongHoc.
