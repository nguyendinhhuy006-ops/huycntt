using System.Text.Json;
using System.Text.Json.Nodes;
using VanBan.Entities;

namespace VanBan.Repositories;

public sealed partial class WorkspaceRepository
{
    private static readonly JsonSerializerOptions MetadataJson = new(Json)
    {
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.Never
    };

    public async Task SaveAsync(SqlWorkspaceSession sql, WorkspaceData before, WorkspaceData after, WorkspaceActor actor)
    {
        foreach (var room in Changed(before.Rooms, after.Rooms))
        {
            await SaveRecordAsync(sql, "PhongHoc", "MaPhong", room.Id, new()
            {
                ["TenPhong"] = room.Name, ["ViTri"] = BlankToNull(room.Detail), ["SucChua"] = room.Capacity
            });
            await UpdateMetadata(sql, "rooms", room.Id, new { room.Building, room.Floor, room.RoomStatus });
        }
        foreach (var category in Changed(before.Categories, after.Categories))
        {
            await SaveRecordAsync(sql, "LoaiThietBi", "MaLoai", category.Id, new()
            {
                ["TenLoai"] = category.Name, ["MoTa"] = BlankToNull(category.Detail)
            });
            await UpdateMetadata(sql, "categories", category.Id, new
            {
                category.Code, category.Unit, category.WarrantyMonths, category.Active, category.CreatedAt, category.UpdatedAt
            });
        }
        foreach (var supplier in Changed(before.Suppliers, after.Suppliers))
        {
            await SaveRecordAsync(sql, "NhaCungCap", "MaNCC", supplier.Id, new()
            {
                ["TenNCC"] = supplier.Name, ["GhiChu"] = BlankToNull(supplier.Detail),
                ["NguoiDaiDien"] = BlankToNull(supplier.ContactName), ["SoDienThoai"] = BlankToNull(supplier.Phone),
                ["Email"] = BlankToNull(supplier.Email), ["DiaChi"] = BlankToNull(supplier.Address),
                ["MaSoThue"] = BlankToNull(supplier.TaxCode), ["Website"] = BlankToNull(supplier.Website),
                ["TrangThai"] = supplier.Active == false ? "Ngừng hợp tác" : "Đang hợp tác"
            });
        }
        foreach (var asset in Changed(before.Assets, after.Assets))
        {
            await SaveRecordAsync(sql, "ThietBi", "MaThietBi", asset.Id, new()
            {
                ["TenThietBi"] = asset.Name, ["MaLoai"] = after.Categories.Find(c => c.Name == asset.Category)?.Id,
                ["MaPhong"] = BlankToNull(asset.Room), ["MaNCC"] = BlankToNull(asset.Supplier),
                ["SoLuong"] = asset.Quantity ?? 1,
                ["TrangThai"] = !asset.Active ? "Ngừng sử dụng" : asset.Condition == "Tốt" ? "Sẵn sàng" : asset.Condition
            });
            await UpdateMetadata(sql, "assets", asset.Id, new { asset.Serial, asset.Condition });
        }
        foreach (var person in Changed(before.People, after.People))
            await SavePersonAsync(sql, before, person);

        foreach (var loan in Changed(before.Loans, after.Loans))
            await SaveLoanAsync(sql, after, loan, actor);

        foreach (var order in Changed(before.Maintenance, after.Maintenance))
        {
            var employee = await sql.FindAsync("SELECT MaNV FROM [legacy].NhanVien WHERE MaNV=@p0", order.AssigneeId);
            await SaveRecordAsync(sql, "BaoTri", "MaBaoTri", order.Id, new()
            {
                ["MaThietBi"] = order.AssetId, ["NgayBaoTri"] = BlankToNull(order.PlannedDate),
                ["NoiDung"] = order.Title, ["ChiPhi"] = order.Cost ?? 0,
                ["MaNVPhuTrach"] = employee?.Text("MaNV"),
                ["TrangThai"] = order.Status == "Hoàn tất" ? "Hoàn thành" : order.Status
            });
            await UpdateMetadata(sql, "maintenance", order.Id, order);
        }

        foreach (var asset in after.Assets)
        {
            var old = before.Assets.Find(item => item.Id == asset.Id);
            var state = WorkspaceRules.AssetState(after, asset);
            if (!Equals(old, asset) || WorkspaceRules.AssetState(before, old!) != state)
                await sql.ExecuteAsync("UPDATE [legacy].ThietBi SET TrangThai=@p1 WHERE MaThietBi=@p0", asset.Id, state);
        }

        foreach (var notice in Changed(before.Notifications, after.Notifications))
        {
            var old = before.Notifications.Find(item => item.Id == notice.Id && item.RecipientId == notice.RecipientId);
            if (old is null)
            {
                var recipient = after.People.Find(person => person.Id == notice.RecipientId);
                if (recipient is null)
                    continue;

                var code = "TB-" + Guid.NewGuid().ToString("N")[..16];
                await SaveRecordAsync(sql, "ThongBao", "MaThongBao", code, new()
                {
                    ["TieuDe"] = notice.Title, ["NoiDung"] = notice.Message,
                    ["NgayThongBao"] = notice.CreatedAt[..10], ["DoiTuong"] = RoleLabel(recipient.Role)
                });
                await UpdateMetadata(sql, "notifications", code, notice with { Id = code });
            }
            else if (old.ReadAt is null && notice.ReadAt is not null)
            {
                await sql.ExecuteAsync("""
                    IF NOT EXISTS (SELECT 1 FROM [app].workspace_reads WHERE notification_code=@p0 AND person_code=@p1)
                        INSERT INTO [app].workspace_reads(notification_code,person_code,read_at) VALUES(@p0,@p1,@p2)
                    """, notice.Id, actor.PersonId, notice.ReadAt);
            }
        }

        foreach (var item in after.Audit.Where(item => before.Audit.All(old => old.Id != item.Id)))
            await sql.ExecuteAsync("""
                INSERT INTO [app].workspace_audit(id,at,message,actor_code) VALUES(@p0,@p1,@p2,@p3)
                """, item.Id, item.At, item.Message, actor.PersonId);
    }

    private async Task SavePersonAsync(SqlWorkspaceSession sql, WorkspaceData before, Person person)
    {
        var account = await sql.FindAsync("""
            SELECT MaTK,MaNV FROM [legacy].TaiKhoan WHERE MaNV=@p0 OR (MaNV IS NULL AND MaTK=@p0)
            """, person.Id);
        var employee = await sql.FindAsync("SELECT MaNV,VaiTro FROM [legacy].NhanVien WHERE MaNV=@p0", person.Id);
        if (employee is not null || account is null)
            await SaveRecordAsync(sql, "NhanVien", "MaNV", person.Id, new()
            {
                ["HoTen"] = person.Name, ["BoPhan"] = BlankToNull(person.Detail), ["Email"] = BlankToNull(person.Email),
                ["SoDienThoai"] = BlankToNull(person.Phone),
                ["VaiTro"] = BlankToNull(person.Position) ?? employee?.OptionalText("VaiTro") ?? RoleLabel(person.Role),
                ["TrangThai"] = person.Enabled ? "Đang làm việc" : "Tạm nghỉ"
            });

        if (account is not null)
        {
            await sql.ExecuteAsync("""
                UPDATE [legacy].TaiKhoan SET HoTen=@p1,VaiTro=@p2,TrangThai=@p3 WHERE MaTK=@p0
                """, account.Text("MaTK"), person.Name, RoleLabel(person.Role), person.Enabled ? "Hoạt động" : "Khóa");
            var old = before.People.Find(item => item.Id == person.Id);
            if (old?.Enabled != person.Enabled || old.Role != person.Role)
                await sql.ExecuteAsync("""
                    UPDATE [app].workspace_sessions SET revoked_at=SYSUTCDATETIME() WHERE account_code=@p0
                    """, account.Text("MaTK"));
        }
        await UpdateMetadata(sql, "people", person.Id, new
        {
            person.Detail, person.Position, person.Email, person.Phone,
            Role = account is null ? person.Role : null
        });
    }

    private async Task SaveLoanAsync(SqlWorkspaceSession sql, WorkspaceData after, Loan loan, WorkspaceActor actor)
    {
        var mappings = (await sql.QueryAsync("SELECT code,data FROM [app].workspace_meta WHERE resource='loanLines'"))
            .Select(row => (Code: row.Text("code"), Mapping: ParseMetadata(row.OptionalText("data")))).ToArray();
        var employee = await sql.FindAsync("SELECT MaNV FROM [legacy].NhanVien WHERE MaNV=@p0", actor.PersonId);
        for (var index = 0; index < loan.Items.Count; index++)
        {
            var item = loan.Items[index];
            var code = mappings.FirstOrDefault(mapping => mapping.Mapping["groupId"]?.GetValue<string>() == loan.Id
                && mapping.Mapping["assetId"]?.GetValue<string>() == item.AssetId).Code;
            code ??= index == 0 ? loan.Id : "MT-" + Guid.NewGuid().ToString("N")[..16];
            var fields = new Dictionary<string, object?>
            {
                ["MaThietBi"] = item.AssetId, ["MaPhong"] = BlankToNull(after.Assets.Find(a => a.Id == item.AssetId)?.Room),
                ["NguoiMuon"] = loan.Borrower, ["MucDich"] = loan.Purpose,
                ["NgayMuon"] = BlankToNull(BusinessDay(loan.Date)), ["NgayTraDuKien"] = BlankToNull(BusinessDay(loan.Due)),
                ["NgayTraThucTe"] = BlankToNull(BusinessDay(item.ReturnedAt)),
                ["TrangThai"] = item.ReturnedAt is not null || loan.Status == "Hoàn tất" ? "Đã trả" : loan.Status
            };
            if (employee is not null)
                fields["MaNVPhuTrach"] = employee.Text("MaNV");
            await SaveRecordAsync(sql, "MuonTra", "MaMuonTra", code, fields);
            await UpdateMetadata(sql, "loanLines", code, new { GroupId = loan.Id, item.AssetId });
            await UpdateMetadata(sql, "loanItems", code, item);
        }

        var head = JsonSerializer.SerializeToNode(loan, Json)!.AsObject();
        head.Remove("items");
        await UpdateMetadata(sql, "loans", loan.Id, head);
    }

    private async Task UpdateMetadata(SqlWorkspaceSession sql, string resource, string code, object update)
    {
        var current = await ReadMetadataAsync(sql, resource, code);
        // Trường tùy chọn bị bỏ trống cần được xóa, các khóa legacy khác được giữ nguyên.
        var fields = JsonSerializer.SerializeToNode(update, MetadataJson)!.AsObject();
        foreach (var field in fields)
        {
            if (field.Value is null)
                current.Remove(field.Key);
            else
                current[field.Key] = field.Value.DeepClone();
        }
        await WriteMetadataAsync(sql, resource, code, current);
    }

    private static string? BlankToNull(string? value) => string.IsNullOrEmpty(value) ? null : value;

    private static IEnumerable<T> Changed<T>(List<T> before, List<T> after) where T : WorkspaceEntry
    {
        var previous = before.ToDictionary(item => item.Id);
        return after.Where(item => !previous.TryGetValue(item.Id, out var existing)
            || JsonSerializer.Serialize(existing, Json) != JsonSerializer.Serialize(item, Json));
    }
}

