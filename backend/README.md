# Smart Classroom — Backend ASP.NET Core .NET 10

Backend đặt tại `VanBan/`. Frontend gọi API workspace, còn repository đọc và ghi các bảng SQL Server đang có trong SmartClassroom. Ví dụ `ThietBi` giữ thiết bị và `TaiKhoan` giữ tài khoản. Các bảng `app.workspace_*` lưu phiên, lịch sử và trường bổ sung cho nghiệp vụ web. Ánh xạ chi tiết nằm trong [BANG_CU_VA_WEB.md](./BANG_CU_VA_WEB.md).

## Chạy trên Windows

Cần .NET 10 SDK, SQL Server và database SmartClassroom có các bảng nghiệp vụ. Hồ sơ `VanBan` trong `Properties/launchSettings.json` chạy tại http://127.0.0.1:3001 và bật môi trường Development.

```powershell
cd backend
dotnet build VanBan
dotnet run --project VanBan -- --migrate
dotnet run --project VanBan
```

Chạy lệnh migration khi chuẩn bị database hoặc thay phiên bản. Migration kiểm tra bảng bổ sung đã tồn tại, mở rộng các trạng thái cũ cần cho nghiệp vụ và gắn chủ sở hữu cho phiếu lịch sử khi tên khớp duy nhất. Máy chủ API khởi động riêng, việc chuẩn bị schema diễn ra khi chạy `--migrate`. Nếu muốn kiểm tra bằng dữ liệu mẫu, chỉ định database hoặc cặp schema kiểm thử qua `Workspace__LegacySchema` và `Workspace__SupportSchema`.

Khởi động frontend ở terminal khác theo [hướng dẫn frontend](../frontend/README.md). Kiểm tra API bằng `GET /api/v1/health/live` và `GET /api/v1/health/ready`. `live` xác nhận tiến trình API đang chạy. `ready` kiểm tra kết nối SQL Server và truy vấn được các bảng cần thiết.

## DefaultConnection

Trong hồ sơ chạy local, [appsettings.Development.json](VanBan/appsettings.Development.json) đặt:

```text
Server=.\SQLEXPRESS;Database=SmartClassroom;Integrated Security=True;Encrypt=True;TrustServerCertificate=True
```

- `Server` chọn SQL Server Express trên máy hiện tại, `Database` chọn cơ sở dữ liệu SmartClassroom.
- `Integrated Security=True` dùng tài khoản Windows chạy API để xác thực. Tài khoản này cần được SQL Server cấp quyền.
- `Encrypt=True` mã hóa kết nối. `TrustServerCertificate=True` dùng cho chứng chỉ local; với SQL Server triển khai, cấu hình chứng chỉ tin cậy và đặt `TrustServerCertificate=False`.

[Program.cs](VanBan/Program.cs) gọi `GetConnectionString("DefaultConnection")` để lấy giá trị dưới `ConnectionStrings`. [SqlWorkspaceDatabase.cs](VanBan/Repositories/SqlWorkspaceDatabase.cs) dùng chuỗi đó khi tạo `Microsoft.Data.SqlClient.SqlConnection`. Có thể ghi đè bằng biến môi trường `ConnectionStrings__DefaultConnection` hoặc .NET User Secrets trong Development.

Ví dụ đặt chuỗi kết nối bằng User Secrets cho một máy Windows dùng tên instance khác:

```powershell
dotnet user-secrets set 'ConnectionStrings:DefaultConnection' 'Server=localhost;Database=SmartClassroom;Integrated Security=True;Encrypt=True;TrustServerCertificate=True' --project VanBan
```

Nếu dùng SQL Authentication, lưu chuỗi chứa `User ID` và `Password` trong cấu hình riêng của môi trường. Khi triển khai, đặt thêm `Workspace__FrontendOrigin` thành origin HTTPS của frontend để kiểm tra nguồn yêu cầu và gửi cookie `Secure`.

## Luồng từ API đến SQL Server

| Thư mục | Trách nhiệm |
| --- | --- |
| `Controllers` | Định tuyến HTTP, đọc cookie và trả phản hồi theo hợp đồng frontend. |
| `Services` | `IWorkspaceService` mô tả thao tác nghiệp vụ, `WorkspaceService` kiểm tra quyền, CSRF, phiên, revision và các quy tắc trước khi lưu. |
| `Repositories` | `IWorkspaceRepository` mô tả thao tác lưu trữ, `WorkspaceRepository` ánh xạ dữ liệu từ các bảng SQL Server và bao thao tác ghi trong transaction. |
| `Entities` | Các kiểu dữ liệu thiết bị, phòng, người dùng, phiếu, lịch sử và thông báo. |
| `Migrations` | Chuẩn bị cấu trúc lưu trữ hỗ trợ cho ứng dụng trên database đã có bảng nghiệp vụ. |

Ví dụ, `POST /api/v1/workspace/commands` đi vào `WorkspaceController.Command`, gọi `IWorkspaceService.CommandAsync`. Sau khi service kiểm tra phiên, quyền và revision, `IWorkspaceRepository.SaveAsync` ghi thay đổi trong cùng giao dịch. Các tên cột tiếng Việt trong truy vấn là tên thật của các bảng SQL Server hiện có. Định danh C# dùng tiếng Anh và repository thuộc namespace `VanBan.Repositories`.

| Phương thức | Đường dẫn | Mục đích |
| --- | --- | --- |
| GET | `/api/v1/workspace` | Tải dữ liệu đã lọc theo quyền và kiểm tra phiên. |
| POST | `/api/v1/workspace/login` | Đăng nhập bằng tài khoản hiện có. |
| POST | `/api/v1/workspace/commands` | Thực hiện lệnh thay đổi dữ liệu. |
| PUT | `/api/v1/workspace/password` | Đổi mật khẩu và thu hồi các phiên cũ. |
| DELETE | `/api/v1/workspace/logout` | Thu hồi phiên hiện tại. |

Đường dẫn đổi mật khẩu và đăng xuất tiếp tục nhận POST để tương thích với frontend cũ. Tài khoản cũ có mật khẩu bcrypt hoặc scrypt đăng nhập bằng mật khẩu hiện tại.

## Source và tài liệu tham khảo

Đối chiếu cách phân lớp, DI và repository qua [Microsoft Learn về truy cập dữ liệu ASP.NET Core](https://learn.microsoft.com/en-us/dotnet/standard/modern-web-applications-azure-architecture/work-with-data-in-asp-net-core-apps), [Microsoft Learn về chuỗi kết nối](https://learn.microsoft.com/en-us/ef/core/miscellaneous/connection-strings), [Microsoft.Data.SqlClient](https://learn.microsoft.com/en-us/sql/connect/ado-net/microsoft-ado-net-sql-server) và [mã nguồn eShop](https://github.com/dotnet/eShop). Repository dùng SqlClient với truy vấn SQL có tham số để tương thích schema legacy.

Trong workspace phát triển, `src/`, `test/` và `scripts/` lưu source và bộ kiểm tra NestJS trước khi chuyển đổi. Bản source gửi review chứa project ASP.NET Core trong `VanBan/` và SQL migration mà project sử dụng.
