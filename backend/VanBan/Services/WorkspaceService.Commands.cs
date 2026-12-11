using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using VanBan.Entities;
using VanBan.Repositories;

namespace VanBan.Services;

public sealed partial class WorkspaceService
{
    public async Task<WorkspaceSnapshot> CommandAsync(WorkspaceRequest request, JsonElement input, CancellationToken cancellationToken)
    {
        var original = await repository.ReadAsync(sql => AuthenticateAsync(sql, request, true), cancellationToken);
        Shape(input, ["revision", "command"]);
        var revision = ReadText(input, "revision", 64, 64, trim: false);
        if (!IdempotencyKeyFormat.IsMatch(request.IdempotencyKey))
            throw new WorkspaceException(422, "KEY_REQUIRED", "Cần Idempotency-Key cho thao tác lưu.");

        var command = Member(input, "command");
        Shape(command, ["type"], ["id", "data", "action"]);
        var type = ReadText(command, "type", 60);
        var id = ReadOptionalText(command, "id", 20);
        if (id is not null)
            CheckCode(id);
        _ = ReadOptionalText(command, "action", 30);
        var data = Member(command, "data");
        var accountPassword = type == "person.save" ? ReadOptionalText(data, "accountPassword", 128, trim: false) : null;
        if (accountPassword is not null)
        {
            Admin(original);
            if (accountPassword.Length < 12)
                throw InvalidData();
        }

        // Băm mật khẩu trước khi lấy khóa ghi SQL. Giá trị rõ chỉ tồn tại trong request.
        var encoded = accountPassword is null ? null : WorkspacePasswords.Create(accountPassword);
        var requestJson = JsonSerializer.Serialize(command, Json);
        var requestHash = encoded is null ? WorkspacePasswords.HashToken(requestJson) :
            Convert.ToHexStringLower(System.Security.Cryptography.HMACSHA256.HashData(
                CredentialRequestKey, System.Text.Encoding.UTF8.GetBytes(requestJson)));

        return await repository.WriteAsync(async sql =>
        {
            var actor = await AssertActiveActor(sql, original);
            var prior = await repository.FindCommandHashAsync(sql, actor.AccountCode, request.IdempotencyKey);
            if (prior is not null && prior != requestHash)
                throw new WorkspaceException(409, "IDEMPOTENCY_CONFLICT", "Khóa đã được dùng với nội dung khác.");

            var before = await repository.LoadAsync(sql, actor);
            if (prior is not null)
                return Snapshot(before, actor);
            if (Revision(before) != revision)
                throw new WorkspaceException(409, "STALE_VERSION", "Dữ liệu đã thay đổi. Tải lại và kiểm tra trước khi lưu.");

            // Giữ snapshot trước lệnh để repository chỉ ghi những bản ghi đã thay đổi.
            var next = JsonSerializer.Deserialize<WorkspaceData>(JsonSerializer.Serialize(before, Json), Json)!;
            string? usernameToSave = null;
            string? personToSave = null;
            switch (type)
            {
                case "asset.save":
                    Operator(actor);
                    SaveAsset(next, Parse<Asset>(data, ["id", "name", "category", "room", "supplier", "serial", "condition", "active"]));
                    break;
                case "room.save":
                    Operator(actor);
                    SaveRoom(next, Parse<Room>(data, ["id", "name", "detail"]), actor);
                    break;
                case "catalog.save":
                    Operator(actor);
                    Shape(data, ["kind", "entry"]);
                    SaveCatalog(next, ReadText(data, "kind", 20), Parse<CatalogEntry>(Member(data, "entry"), ["id", "name", "detail"]));
                    break;
                case "person.save":
                    Admin(actor);
                    string[] requiredPersonFields = ["id", "name", "detail", "role", "enabled"];
                    Shape(data, requiredPersonFields,
                        ["email", "phone", "position", "username", "hasAccount", "accountPassword"]);
                    var personNode = JsonNode.Parse(data.GetRawText())!.AsObject();
                    personNode.Remove("accountPassword");
                    var person = Parse<Person>(JsonSerializer.SerializeToElement(personNode), requiredPersonFields);
                    var old = next.People.Find(item => item.Id == person.Id);
                    usernameToSave = Optional(person.Username, 100);
                    if (usernameToSave is not null && usernameToSave != old?.Username && encoded is null)
                        throw new WorkspaceException(422, "PASSWORD_REQUIRED", "Nhập mật khẩu để cấp hoặc đổi tên tài khoản.");
                    if (encoded is not null && (usernameToSave is null || !Regex.IsMatch(usernameToSave, @"\A[A-Za-z0-9._-]{1,100}\z")))
                        throw new WorkspaceException(422, "USERNAME_REQUIRED", "Điền tên đăng nhập hợp lệ để cấp mật khẩu.");
                    personToSave = person.Id = CheckCode(person.Id);
                    person.Username = old?.Username;
                    person.HasAccount = old?.HasAccount;
                    SavePerson(next, person, actor);
                    break;
                case "loan.create":
                    CreateLoan(next, data, actor);
                    break;
                case "loan.action":
                    ApplyLoanAction(next, id, data, actor);
                    break;
                case "maintenance.create":
                case "maintenance.request":
                    CreateMaintenance(next, data, actor, type == "maintenance.request");
                    break;
                case "maintenance.action":
                    ApplyMaintenanceAction(next, id, data, actor);
                    break;
                case "notifications.read":
                    MarkNotificationsRead(next, data, actor);
                    break;
                default:
                    throw new WorkspaceException(422, "UNKNOWN_COMMAND", "Thao tác không được hỗ trợ.");
            }
            if (before.Audit.Count == next.Audit.Count)
                WorkspaceRules.Audit(next, $"{actor.PersonId} · {type} · {id}");

            await repository.SaveAsync(sql, before, next, actor);
            if (encoded is not null && personToSave is not null)
            {
                var person = next.People.Single(item => item.Id == personToSave);
                await SaveAccountAsync(sql, actor, person, usernameToSave!, encoded);
            }
            await repository.RecordCommandAsync(sql, actor.AccountCode, request.IdempotencyKey, requestHash);

            return Snapshot(await repository.LoadAsync(sql, actor), actor);
        }, cancellationToken);
    }

    private async Task<WorkspaceActor> AssertActiveActor(SqlWorkspaceSession sql, WorkspaceActor original)
    {
        var actor = await ActorAsync(sql, original.SessionId);
        if (actor.MustChangePassword)
            throw new WorkspaceException(403, "PASSWORD_CHANGE_REQUIRED", "Bạn cần đổi mật khẩu trước khi thao tác.");
        return actor;
    }

    private async Task SaveAccountAsync(SqlWorkspaceSession sql, WorkspaceActor actor, Person person, string username, string encoded)
    {
        var account = await repository.FindPersonAccountAsync(sql, person.Id);
        var existingId = account?.AccountCode;
        if (existingId == actor.AccountCode)
            throw new WorkspaceException(422, "SELF_PASSWORD", "Dùng chức năng đổi mật khẩu cá nhân.");

        if (await repository.UsernameExistsAsync(sql, username, existingId))
            throw new WorkspaceException(409, "USERNAME_EXISTS", "Tên đăng nhập đã được sử dụng.");

        var accountCode = existingId ?? "TK" + Guid.NewGuid().ToString("N")[..16];
        await repository.SaveAccountAsync(sql, accountCode, account is null ? person.Id : account.EmployeeId,
            person, username, encoded);
        await repository.RevokeAccountSessionsAsync(sql, accountCode);
    }

    private static void SaveAsset(WorkspaceData data, Asset asset)
    {
        asset.Id = CheckCode(asset.Id);
        asset.Name = Text(asset.Name, 200, 1);
        asset.Category = Text(asset.Category, 100);
        asset.Room = Text(asset.Room, 20);
        asset.Supplier = Text(asset.Supplier, 20);
        asset.Serial = Text(asset.Serial, 160);
        ValidateChoice(asset.Condition, "Tốt", "Hỏng", "Bảo trì");
        var old = data.Assets.Find(item => item.Id == asset.Id);
        asset.Quantity ??= old?.Quantity ?? 1;
        if (asset.Quantity is < 0 or > 100000)
            throw InvalidData();

        if (!data.Categories.Any(category => category.Name == asset.Category && (category.Active != false || old?.Category == category.Name))
            || !data.Rooms.Any(room => room.Id == asset.Room && (room.RoomStatus != "Ngừng sử dụng" || old?.Room == room.Id))
            || (asset.Supplier.Length > 0 && !data.Suppliers.Any(supplier =>
                supplier.Id == asset.Supplier && (supplier.Active != false || old?.Supplier == supplier.Id))))
            throw new WorkspaceException(422, "INVALID_REFERENCE", "Kiểm tra loại, phòng và nhà cung cấp.");

        if (asset.Serial.Length > 0 && data.Assets.Any(item => item.Id != asset.Id && item.Serial == asset.Serial))
            throw new WorkspaceException(409, "SERIAL_EXISTS", "Serial đã được sử dụng bởi thiết bị khác.");

        var held = WorkspaceRules.Held(data, asset.Id);
        if (asset.Quantity < held || held > 0 && (!asset.Active || asset.Condition != "Tốt" || asset.Room != old?.Room))
            throw new WorkspaceException(409, "ASSET_BUSY", "Cần nhận trả thiết bị trước khi thay đổi tình trạng hoặc vị trí.");
        if (data.Maintenance.Any(order => order.AssetId == asset.Id && order.Status == "Đang xử lý") && asset.Condition != "Bảo trì")
            throw new WorkspaceException(409, "ASSET_BUSY", "Cần nghiệm thu bảo trì trước khi đổi tình trạng.");
        Replace(data.Assets, asset);
    }

    private static void SaveRoom(WorkspaceData data, Room room, WorkspaceActor actor)
    {
        room.Id = CheckCode(room.Id);
        room.Name = Text(room.Name, 100, 1);
        room.Detail = Text(room.Detail, 200);
        room.Building = Optional(room.Building, 160);
        room.Floor = Optional(room.Floor, 40);
        if (room.Capacity is < 1 or > 2000)
            throw InvalidData();
        if (room.RoomStatus is not null)
            ValidateChoice(room.RoomStatus, "Đang sử dụng", "Bảo trì", "Ngừng sử dụng");
        if (data.Rooms.Any(item => item.Id != room.Id && (Normalized(item.Id) == Normalized(room.Id)
            || Normalized(item.Name) == Normalized(room.Name))))
            throw Business("Mã hoặc tên phòng đã tồn tại.");

        var updated = Replace(data.Rooms, room);
        WorkspaceRules.Audit(data, $"{(updated ? "Cập nhật" : "Thêm")} phòng {room.Id} · {room.Name}");
    }

    private static void SavePerson(WorkspaceData data, Person person, WorkspaceActor actor)
    {
        person.Id = CheckCode(person.Id);
        person.Name = Text(person.Name, 160, 1);
        person.Detail = Text(person.Detail, 500, 1);
        person.Email = Optional(person.Email, 150);
        person.Phone = Optional(person.Phone, 20);
        person.Position = Optional(person.Position, 100);
        ValidateChoice(person.Role, "admin", "staff", "lecturer");
        var old = data.People.Find(item => item.Id == person.Id);
        if (data.People.Any(item => item.Id != person.Id && Normalized(item.Id) == Normalized(person.Id)))
            throw Business("Mã hồ sơ đã tồn tại.");
        CheckContact(person.Email, person.Phone, false);
        if (!string.IsNullOrEmpty(person.Email) && data.People.Any(item => item.Id != person.Id
            && !string.IsNullOrEmpty(item.Email) && Normalized(item.Email) == Normalized(person.Email)))
            throw Business("Email đã được sử dụng.");
        if (old?.Id == actor.PersonId && (!person.Enabled || person.Role != old.Role))
            throw Business("Không thể khóa hoặc đổi vai trò của tài khoản đang sử dụng.");
        if (old is { Role: "admin", Enabled: true } && (!person.Enabled || person.Role != "admin")
            && !data.People.Any(item => item.Id != old.Id && item.Role == "admin" && item.Enabled))
            throw Business("Cần giữ ít nhất một quản trị viên đang hoạt động.");

        var updated = Replace(data.People, person);
        WorkspaceRules.Audit(data, $"{(updated ? "Cập nhật" : "Thêm")} hồ sơ {person.Id} · {person.Name}");
    }

    private static void SaveCatalog(WorkspaceData data, string kind, CatalogEntry entry)
    {
        ValidateChoice(kind, "categories", "suppliers");
        var category = kind == "categories";
        var entries = category ? data.Categories : data.Suppliers;
        var old = entries.Find(item => item.Id == entry.Id);
        entry.Id = CheckCode(entry.Id);
        entry.Name = Text(entry.Name, 160, 1);
        entry.Detail = Text(entry.Detail, 500);
        entry.Code = Optional(entry.Code, 20);
        entry.Unit = Optional(entry.Unit, 30);
        entry.ContactName = Optional(entry.ContactName, 100);
        entry.Phone = Optional(entry.Phone, 20);
        entry.Email = Optional(entry.Email, 150);
        entry.Address = Optional(entry.Address, 300);
        entry.Website = Optional(entry.Website, 250);
        entry.TaxCode = Optional(entry.TaxCode, 30);
        _ = Optional(entry.CreatedAt, 40);
        _ = Optional(entry.UpdatedAt, 40);
        if (entry.WarrantyMonths is < 0 or > 240)
            throw InvalidData();
        var others = entries.Where(item => item.Id != entry.Id).ToArray();
        if (others.Any(item => Normalized(item.Id) == Normalized(entry.Id) || Normalized(item.Name) == Normalized(entry.Name)))
            throw Business("Mã hoặc tên đã tồn tại. Vui lòng dùng tên khác.");

        if (category)
        {
            _ = CheckCode(entry.Code);
            _ = Text(entry.Unit, 30, 1);
            if (others.Any(item => Normalized(item.Code ?? item.Id) == Normalized(entry.Code!)))
                throw Business("Mã viết tắt đã tồn tại.");
            if (old is not null && old.Name != entry.Name)
            {
                foreach (var asset in data.Assets.Where(asset => asset.Category == old.Name))
                    asset.Category = entry.Name;
            }
        }
        else
        {
            CheckContact(entry.Email, entry.Phone, true);
            if (!string.IsNullOrEmpty(entry.Website) && (!Uri.TryCreate(entry.Website, UriKind.Absolute, out var website)
                || website.Scheme is not ("http" or "https")))
                throw Business("Website phải là địa chỉ bắt đầu bằng https:// hoặc http://.");
            if (!string.IsNullOrEmpty(entry.TaxCode) && others.Any(item =>
                !string.IsNullOrEmpty(item.TaxCode) && Normalized(item.TaxCode) == Normalized(entry.TaxCode)))
                throw Business("Mã số thuế đã được sử dụng bởi nhà cung cấp khác.");
        }
        entry.UpdatedAt = WorkspaceRules.Now();
        entry.CreatedAt = old is null ? entry.UpdatedAt : old.CreatedAt;
        Replace(entries, entry);
        WorkspaceRules.Audit(data, $"{(old is null ? "Thêm" : "Cập nhật")} {(category ? "loại thiết bị" : "nhà cung cấp")} {entry.Id} · {entry.Name}");
    }

    private static void MarkNotificationsRead(WorkspaceData data, JsonElement input, WorkspaceActor actor)
    {
        Shape(input, [], ["ids"]);
        if (!data.People.Any(person => person.Id == actor.PersonId && person.Enabled))
            throw Business("Tài khoản không còn hoạt động.");
        var ids = Member(input, "ids");
        var filter = ids.ValueKind == JsonValueKind.Undefined ? null : ReadCodeList(ids, int.MaxValue);
        if (filter?.Any(id => !data.Notifications.Any(item => item.Id == id && item.RecipientId == actor.PersonId)) == true)
            throw Business("Bạn không có quyền cập nhật thông báo này.");
        foreach (var item in data.Notifications.Where(item => item.RecipientId == actor.PersonId && item.ReadAt is null
            && (filter is null || filter.Contains(item.Id))))
            item.ReadAt = WorkspaceRules.Now();
    }

    private static bool Replace<T>(List<T> items, T value) where T : WorkspaceEntry
    {
        var index = items.FindIndex(item => item.Id == value.Id);
        if (index < 0)
            items.Add(value);
        else
            items[index] = value;
        return index >= 0;
    }

    private static string Normalized(string text) =>
        Regex.Replace(text.Normalize(System.Text.NormalizationForm.FormKC).Trim(), @"\s+", " ").ToLowerInvariant();

    private static void CheckContact(string? email, string? phone, bool supplier)
    {
        if (!string.IsNullOrEmpty(email) && !Regex.IsMatch(email, @"\A[^\s@]+@[^\s@]+\.[^\s@]+\z"))
            throw Business("Email không hợp lệ.");
        if (!string.IsNullOrEmpty(phone) && (!Regex.IsMatch(phone, @"\A[+\d\s().-]+\z") ||
            Regex.Replace(phone, @"\D", "").Length < 8 || supplier && Regex.Replace(phone, @"\D", "").Length > 16))
            throw Business("Số điện thoại không hợp lệ.");
    }

    private static JsonElement Member(JsonElement value, string name) =>
        value.ValueKind == JsonValueKind.Object && value.TryGetProperty(name, out var result) ? result : default;

    private static void Shape(JsonElement value, string[] required, string[]? optional = null)
    {
        if (value.ValueKind != JsonValueKind.Object || required.Any(key => Member(value, key).ValueKind == JsonValueKind.Undefined))
            throw InvalidData();
        var seen = new HashSet<string>();
        foreach (var field in value.EnumerateObject())
        {
            if (!seen.Add(field.Name) || !(required.Contains(field.Name) || optional?.Contains(field.Name) == true))
                throw InvalidData();
        }
    }

    private static T Parse<T>(JsonElement value, string[] required)
    {
        if (value.ValueKind != JsonValueKind.Object || required.Any(key => Member(value, key).ValueKind is JsonValueKind.Null or JsonValueKind.Undefined))
            throw InvalidData();
        try { return value.Deserialize<T>(Json) ?? throw InvalidData(); }
        catch (JsonException) { throw InvalidData(); }
    }

    private static string ReadText(JsonElement input, string key, int max, int min = 0, bool trim = true) =>
        Text(Member(input, key).ValueKind == JsonValueKind.String ? Member(input, key).GetString() : null, max, min, trim);

    private static string? ReadOptionalText(JsonElement input, string key, int max, bool trim = true) =>
        Member(input, key).ValueKind == JsonValueKind.Undefined ? null : ReadText(input, key, max, trim: trim);

    private static string Text(string? value, int max, int min = 0, bool trim = true)
    {
        var content = trim ? value?.Trim() : value;
        if (content is null || content.Length > max || content.Length < min)
            throw InvalidData();
        return content;
    }

    private static string? Optional(string? value, int maximum) => value is null ? null : Text(value, maximum);

    private static string CheckCode(string? value)
    {
        var code = Text(value, 20, 1);
        if (!Regex.IsMatch(code, @"\A[A-Za-z0-9._-]{1,20}\z"))
            throw InvalidData();
        return code;
    }

    private static string[] ReadCodeList(JsonElement value, int maximum)
    {
        if (value.ValueKind != JsonValueKind.Array || value.GetArrayLength() > maximum)
            throw InvalidData();
        return value.EnumerateArray().Select(item => CheckCode(item.ValueKind == JsonValueKind.String ? item.GetString() : null)).ToArray();
    }

    private static string ReadDay(JsonElement value, string field)
    {
        var day = ReadText(value, field, 10, 10);
        if (!DateOnly.TryParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            throw InvalidData();
        return day;
    }

    private static void ValidateChoice(string? value, params string[] supported)
    {
        if (value is null || !supported.Contains(value))
            throw InvalidData();
    }

    private static void Operator(WorkspaceActor actor)
    {
        if (actor.Role == "lecturer")
            throw new WorkspaceException(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này.");
    }

    private static void Admin(WorkspaceActor actor)
    {
        if (actor.Role != "admin")
            throw new WorkspaceException(403, "FORBIDDEN", "Chỉ quản trị viên được quản lý tài khoản.");
    }

    private static WorkspaceException InvalidData() => new(422, "VALIDATION_ERROR", "Dữ liệu gửi lên không hợp lệ.");
    private static WorkspaceException Business(string message) => new(422, "BUSINESS_RULE", message);
}
