# Smart Classroom — Frontend React, TypeScript và Tailwind CSS

Frontend gọi backend ASP.NET Core qua `/api/v1/workspace`. Backend kiểm tra phiên, quyền và token CSRF trước khi ghi vào SQL Server.

## Chạy ứng dụng

Mở terminal thứ nhất tại thư mục gốc. Cấu hình `DefaultConnection` và chuẩn bị các bảng theo [hướng dẫn backend](../backend/README.md).

```powershell
cd backend
dotnet run --project VanBan
```

Mở terminal thứ hai tại thư mục gốc.

```powershell
cd frontend
npm ci
npm run dev
```

Mở http://127.0.0.1:5173/#/login. Chế độ API sử dụng tài khoản hiện có trong bảng `TaiKhoan`. Đặt `VITE_DATA_MODE=demo` trong `.env.local` để chạy thử với dữ liệu mẫu trong trình duyệt.

## Tổ chức source

| Vị trí | Trách nhiệm |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | Khởi động React, quản lý phiên, điều phối màn hình và đồng bộ dữ liệu. |
| `src/pages/`, `src/components/` | Màn hình và thành phần giao diện. |
| `src/api/authApi.ts` | Đăng nhập, đổi mật khẩu và đăng xuất. |
| `src/api/workspaceApi.ts` | Tải dữ liệu và gửi lệnh quản trị, thiết bị, mượn trả, bảo trì và thông báo. |
| `src/api/workspaceCommand.ts` | Chuyển thay đổi của màn hình thành lệnh nghiệp vụ. |
| `src/api/httpClient.ts` | Gửi HTTP cùng cookie phiên, gắn token CSRF và xử lý lỗi. |
| `src/types/`, `src/domain/` | Dữ liệu trao đổi với API và các quy tắc nghiệp vụ phía giao diện. |
| `src/utils/`, `src/styles/` | Tiện ích trình duyệt, lưu dữ liệu demo, CSS giao diện và Tailwind. |

Ví dụ, màn hình đổi mật khẩu gọi `authApi.changePassword`. Module này gọi `httpClient.ts` để gửi `PUT /api/v1/workspace/password` kèm cookie phiên và token CSRF.

Trình duyệt dùng đường dẫn cùng origin. Khi chạy dev hoặc preview, `vite.config.ts` chuyển tiếp các yêu cầu `/api/…` tới `http://127.0.0.1:3001`, đọc từ `api.config.ts`. Đặt `API_PROXY_TARGET` trong `.env.local` nếu backend chạy ở địa chỉ khác, sau đó khởi động lại Vite.

| Phương thức | Đường dẫn | Mục đích |
| --- | --- | --- |
| GET | `/api/v1/workspace` | Tải dữ liệu và phiên làm việc |
| POST | `/api/v1/workspace/login` | Đăng nhập |
| POST | `/api/v1/workspace/commands` | Lưu lệnh nghiệp vụ kèm revision và khóa idempotency |
| PUT | `/api/v1/workspace/password` | Đổi mật khẩu |
| DELETE | `/api/v1/workspace/logout` | Thu hồi phiên đăng nhập |

Trợ lý xử lý câu hỏi theo kịch bản từ dữ liệu đã tải. Xuất CSV và in PDF thực hiện trong trình duyệt.

## Kiểm tra và build

```powershell
npm test
npm run build
npm run test:e2e
```

Bộ E2E demo tự khởi động Vite và dùng Chrome tại `C:/Program Files/Google/Chrome/Application/chrome.exe`. Bộ E2E SQL dùng `playwright.live.config.ts` và cần backend trỏ tới database kiểm thử.

`npm run build` tạo thư mục `dist/`. Khi triển khai, cấu hình reverse proxy trên cùng domain để chuyển `/api` tới backend ASP.NET Core, dùng HTTPS và cấu hình cookie production tương ứng.

Đối chiếu cách khởi động ứng dụng và cấu hình build với [mẫu React TypeScript của Vite](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts).
