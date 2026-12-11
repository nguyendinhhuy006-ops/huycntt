using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using VanBan.Entities;

namespace VanBan.Repositories;

public sealed partial class WorkspaceRepository
{
    public async Task<WorkspaceData> LoadAsync(SqlWorkspaceSession sql, WorkspaceActor actor)
    {
        var rows = await sql.QueryAsync("SELECT resource,code,data FROM [app].workspace_meta ORDER BY resource,code");
        var metadata = rows.ToDictionary(row => (row.Text("resource"), row.Text("code")),
            row => ParseMetadata(row.OptionalText("data")));
        JsonObject Extra(string resource, string code) =>
            metadata.GetValueOrDefault((resource, code)) ?? new JsonObject();

        var data = new WorkspaceData();
        var accounts = await sql.QueryAsync("SELECT MaTK,TenDangNhap,HoTen,VaiTro,TrangThai,MaNV FROM [legacy].TaiKhoan ORDER BY MaTK");
        foreach (var row in await sql.QueryAsync("SELECT * FROM [legacy].NhanVien ORDER BY MaNV"))
        {
            var person = FromMetadata<Person>(Extra("people", row.Text("MaNV")));
            person.Id = row.Text("MaNV");
            person.Name = row.Text("HoTen");
            person.Detail = row.Text("BoPhan");
            person.Enabled = row.Text("TrangThai") == "Đang làm việc";
            person.Email = row.OptionalText("Email");
            person.Phone = row.OptionalText("SoDienThoai");
            person.Position = row.OptionalText("VaiTro");
            person.Username = null;
            person.HasAccount = accounts.Any(account => account.Text("MaNV") == person.Id);
            data.People.Add(person);
        }

        foreach (var account in accounts)
        {
            var id = account.OptionalText("MaNV") ?? account.Text("MaTK");
            var person = data.People.Find(item => item.Id == id);
            if (person is null)
            {
                person = FromMetadata<Person>(Extra("people", id));
                person.Id = id;
                person.Name = account.Text("HoTen");
                person.Enabled = true;
                data.People.Add(person);
            }

            person.Role = RoleOf(account.Text("VaiTro"));
            person.Enabled = person.Enabled && account.Text("TrangThai") == "Hoạt động";
            person.Username = account.Text("TenDangNhap");
            person.HasAccount = true;
        }

        foreach (var row in await sql.QueryAsync("SELECT * FROM [legacy].PhongHoc ORDER BY MaPhong"))
        {
            var id = row.Text("MaPhong");
            var room = new Room
            {
                Id = id, Name = row.Text("TenPhong"), Detail = row.Text("ViTri"),
                Capacity = row.Value("SucChua") is int capacity ? capacity : null
            };
            data.Rooms.Add(Merge(room, Extra("rooms", id)));
        }

        foreach (var row in await sql.QueryAsync("SELECT * FROM [legacy].LoaiThietBi ORDER BY MaLoai"))
        {
            var id = row.Text("MaLoai");
            var category = new CatalogEntry
            {
                Id = id, Name = row.Text("TenLoai"), Detail = row.Text("MoTa"),
                Code = id, Unit = "Chiếc", Active = true
            };
            data.Categories.Add(Merge(category, Extra("categories", id)));
        }

        foreach (var row in await sql.QueryAsync("SELECT * FROM [legacy].NhaCungCap ORDER BY MaNCC"))
        {
            var id = row.Text("MaNCC");
            var supplier = Merge(new CatalogEntry
            {
                Id = id, Name = row.Text("TenNCC"), Detail = row.Text("GhiChu"),
                ContactName = row.OptionalText("NguoiDaiDien"), Phone = row.OptionalText("SoDienThoai"),
                Email = row.OptionalText("Email"), Address = row.OptionalText("DiaChi"),
                TaxCode = row.OptionalText("MaSoThue"), Website = row.OptionalText("Website")
            }, Extra("suppliers", id));
            supplier.Active = row.Text("TrangThai") == "Đang hợp tác";
            data.Suppliers.Add(supplier);
        }

        foreach (var row in await sql.QueryAsync("SELECT * FROM [legacy].ThietBi ORDER BY MaThietBi"))
        {
            var id = row.Text("MaThietBi");
            var extra = Extra("assets", id);
            var status = row.Text("TrangThai");
            var asset = new Asset
            {
                Id = id, Name = row.Text("TenThietBi"),
                Category = data.Categories.Find(category => category.Id == row.Text("MaLoai"))?.Name ?? "",
                Room = row.Text("MaPhong"), Supplier = row.Text("MaNCC"),
                Serial = extra["serial"]?.GetValue<string>() ?? "",
                Quantity = row.Value("SoLuong") is { } amount ? Convert.ToInt32(amount, CultureInfo.InvariantCulture) : null,
                Active = status != "Ngừng sử dụng",
                Condition = status switch
                {
                    "Hỏng" or "Bảo trì" => status,
                    "Ngừng sử dụng" => extra["condition"]?.GetValue<string>() ?? "Tốt",
                    _ => "Tốt"
                }
            };
            data.Assets.Add(Merge(asset, Extra("assetsExtra", id)));
        }

        foreach (var row in await sql.QueryAsync("SELECT * FROM [legacy].MuonTra ORDER BY MaMuonTra"))
        {
            var line = row.Text("MaMuonTra");
            var id = Extra("loanLines", line)["groupId"]?.GetValue<string>() ?? line;
            var loan = data.Loans.Find(item => item.Id == id);
            if (loan is null)
            {
                var head = Extra("loans", id);
                loan = FromMetadata<Loan>(head);
                loan.Id = id;
                loan.Borrower = row.Text("NguoiMuon");
                loan.Purpose = row.OptionalText("MucDich") ?? string.Join(" · ", new[] { row.Text("MonHoc"), row.Text("Lop") }.Where(item => item.Length > 0));
                if (loan.Purpose.Length == 0)
                    loan.Purpose = "Hồ sơ mượn thiết bị";

                var date = SqlDate(row, "NgayMuon");
                var due = SqlDate(row, "NgayTraDuKien");
                if (BusinessDay(loan.Date) != date)
                    loan.Date = date;
                if (BusinessDay(loan.Due) != due)
                    loan.Due = due.Length == 0 ? "" : due + "T23:59:59+07:00";
                loan.Status = row.Text("TrangThai") switch
                {
                    "Đã duyệt" or "Đang mượn" or "Từ chối" or "Đã hủy" or "Trả một phần" => row.Text("TrangThai"),
                    "Đã trả" => "Hoàn tất",
                    "Quá hạn" => "Đang mượn",
                    _ => "Chờ duyệt"
                };
                loan.Items = [];
                data.Loans.Add(loan);
            }

            var returned = Extra("loanItems", line);
            var returnedDate = SqlDate(row, "NgayTraThucTe");
            var returnedAt = returned["returnedAt"]?.GetValue<string>();
            loan.Items.Add(new LoanItem(row.Text("MaThietBi"),
                returnedDate.Length == 0 ? null : BusinessDay(returnedAt) == returnedDate ? returnedAt : returnedDate,
                returnedDate.Length == 0 ? null : returned["condition"]?.GetValue<string>()));
        }

        foreach (var loan in data.Loans)
        {
            if (Extra("loans", loan.Id)["status"] is null && loan.Items.All(item => item.ReturnedAt is not null))
                loan.Status = "Hoàn tất";
            if (loan.Items.Any(item => item.ReturnedAt is not null) && loan.Items.Any(item => item.ReturnedAt is null))
                loan.Status = "Trả một phần";
        }

        foreach (var row in await sql.QueryAsync("SELECT * FROM [legacy].BaoTri ORDER BY MaBaoTri"))
        {
            var id = row.Text("MaBaoTri");
            var order = FromMetadata<MaintenanceOrder>(Extra("maintenance", id));
            order.Id = id;
            order.AssetId = row.Text("MaThietBi");
            order.Title = row.Text("NoiDung");
            order.PlannedDate = SqlDate(row, "NgayBaoTri");
            order.AssigneeId = row.OptionalText("MaNVPhuTrach") ?? order.AssigneeId;
            order.Status = row.Text("TrangThai") == "Hoàn thành" ? "Hoàn tất" : row.Text("TrangThai");
            order.Cost = Convert.ToDecimal(row.Value("ChiPhi"), CultureInfo.InvariantCulture);
            data.Maintenance.Add(order);
        }

        var reads = await sql.QueryAsync("SELECT notification_code,read_at FROM [app].workspace_reads WHERE person_code=@p0", actor.PersonId);
        foreach (var row in await sql.QueryAsync("SELECT * FROM [legacy].ThongBao ORDER BY NgayThongBao DESC,MaThongBao"))
        {
            var id = row.Text("MaThongBao");
            var extra = Extra("notifications", id);
            var recipient = extra["recipientId"]?.GetValue<string>();
            if (recipient is not null ? recipient != actor.PersonId : row.Text("DoiTuong") != RoleLabel(actor.Role) && row.Text("DoiTuong") != "Tất cả")
                continue;

            var notice = Merge(new WorkspaceNotification
            {
                Id = id, RecipientId = actor.PersonId, Title = row.Text("TieuDe"),
                Message = row.Text("NoiDung"), CreatedAt = SqlDate(row, "NgayThongBao")
            }, extra);
            if (reads.Find(read => read.Text("notification_code") == id)?.Value("read_at") is DateTimeOffset at)
                notice.ReadAt = Timestamp(at);
            data.Notifications.Add(notice);
        }

        foreach (var row in await sql.QueryAsync("SELECT TOP (200) id,at,message FROM [app].workspace_audit ORDER BY at DESC,id"))
            data.Audit.Add(new AuditEntry((Guid)row.Value("id")!, Timestamp((DateTimeOffset)row.Value("at")!), row.Text("message")));

        return data;
    }

    private static T Merge<T>(T defaults, JsonObject metadata)
    {
        var combined = System.Text.Json.JsonSerializer.SerializeToNode(defaults, Json)!.AsObject();
        Overlay(combined, metadata);
        return combined.Deserialize<T>(Json)!;
    }
}

