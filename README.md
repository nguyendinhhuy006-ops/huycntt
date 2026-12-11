# Smart Classroom

Ứng dụng quản lý thiết bị phòng học, mượn trả và bảo trì.

[Bản demo công khai trên Vercel](https://smart-classroom-demo-xi.vercel.app/)

Đăng nhập bằng `admin`, `staff` hoặc `giangvien` với mật khẩu mẫu `Demo@123`. Thao tác trên bản demo được lưu trong trình duyệt.

## Chạy bản demo cục bộ

Cần Node.js 24 và npm.

```powershell
cd frontend
npm ci
$env:VITE_DATA_MODE='demo'
npm run dev
```

Mở http://127.0.0.1:5173. Chạy `npm run build` với cùng biến môi trường để tạo bản tĩnh trong `frontend/dist`.

## Mã nguồn

- [Frontend](frontend/README.md) dùng React, TypeScript và Tailwind CSS.
- [Backend](backend/README.md) dùng ASP.NET Core .NET 10 và SQL Server. Chế độ API cần một cơ sở dữ liệu SmartClassroom có sẵn các bảng nghiệp vụ. Migration trong kho chuẩn bị phần lưu trữ hỗ trợ cho ứng dụng.
