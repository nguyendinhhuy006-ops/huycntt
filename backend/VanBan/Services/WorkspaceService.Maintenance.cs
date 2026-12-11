using System.Text.Json;
using VanBan.Entities;
using VanBan.Repositories;

namespace VanBan.Services;

public sealed partial class WorkspaceService
{
    private sealed record Assignment(string AssigneeId, string SupplierId, string PlannedDate, string Mode, string? ExpectedReturnDate);

    private static void CreateMaintenance(WorkspaceData workspace, JsonElement input, WorkspaceActor actor, bool isRequest)
    {
        Shape(input, ["id", "input"]);
        var id = CheckCode(ReadText(input, "id", 20));
        var draft = Member(input, "input");
        var required = new[] { "assetId", "title", "type", "plannedDate", "notes" };
        if (isRequest)
            Shape(draft, required);
        else
            Shape(draft, [.. required, "assigneeId", "supplierId", "mode"], ["expectedReturnDate"]);

        if (workspace.Maintenance.Any(item => item.Id == id))
            throw new WorkspaceException(409, "CODE_EXISTS", "Mã phiếu đã tồn tại.");

        var order = new MaintenanceOrder
        {
            Id = id, AssetId = CheckCode(ReadText(draft, "assetId", 20)), Title = ReadText(draft, "title", 200, 1),
            Type = ReadText(draft, "type", 20), PlannedDate = ReadDay(draft, "plannedDate"),
            Notes = ReadText(draft, "notes", 1000), RequesterId = actor.PersonId, CreatedAt = WorkspaceRules.Now()
        };
        ValidateChoice(order.Type, "Bảo dưỡng", "Sửa chữa");
        CheckRepairAsset(workspace, order.AssetId);
        if (workspace.Maintenance.Any(item => item.AssetId == order.AssetId && item.Status is "Chờ tiếp nhận" or "Đã lên lịch" or "Đang xử lý"))
            throw Business("Thiết bị đã có yêu cầu hoặc phiếu bảo trì đang mở.");

        if (isRequest)
        {
            if (actor.Role != "lecturer" || !ActiveActor(workspace, actor))
                throw Business("Chỉ giảng viên đang hoạt động được gửi yêu cầu.");
            order.Status = "Chờ tiếp nhận";
            order.History =
            [
                new MaintenanceEvent(order.CreatedAt, actor.PersonId, "Yêu cầu mới",
                    "Giảng viên gửi yêu cầu, chờ tiếp nhận và chọn hướng xử lý.")
            ];
            WorkspaceRules.Audit(workspace, $"{actor.PersonId} gửi {order.Id}");
            WorkspaceRules.Notify(workspace, workspace.People.Where(person => person.Role != "lecturer").Select(person => person.Id),
                actor.PersonId, $"Yêu cầu bảo trì mới · {order.Id}", $"{order.AssetId} · {order.Title}",
                "maintenance", "maintenance?view=" + order.Id);
        }
        else
        {
            AuthorizeMaintenance(workspace, actor);
            SetAssignment(workspace, order, ReadAssignment(draft), actor);
            order.Status = "Đã lên lịch";
            MaintenanceHistory(workspace, order, actor, "Giao phiếu bảo trì", order.Mode == "internal"
                ? "Giao nhân viên sửa nội bộ." : "Gửi đơn vị sửa chữa; chờ nhận phiếu và bàn giao.");
        }
        workspace.Maintenance.Insert(0, order);
    }

    private static void ApplyMaintenanceAction(WorkspaceData workspace, string? id, JsonElement input, WorkspaceActor actor)
    {
        Shape(input, ["action"], ["values"]);
        var action = ReadText(input, "action", 20);
        ValidateChoice(action, "accept", "receive", "start", "cancel", "complete", "reassign", "escalate");
        var values = Member(input, "values");
        if (values.ValueKind == JsonValueKind.Undefined)
            values = JsonSerializer.SerializeToElement(new { });
        AuthorizeMaintenance(workspace, actor);
        var order = workspace.Maintenance.Find(item => item.Id == id) ?? throw Business("Không tìm thấy phiếu bảo trì.");

        switch (action)
        {
            case "accept":
                AcceptMaintenance(workspace, order, values, actor);
                return;
            case "reassign":
                ReassignMaintenance(workspace, order, values, actor);
                return;
            case "escalate":
                EscalateMaintenance(workspace, order, values, actor);
                return;
        }

        if (action == "cancel" ? actor.Role != "admin" && order.AssigneeId != actor.PersonId : !MayOperate(order, actor))
            throw Business("Chỉ người được phân công mới có quyền thực hiện thao tác này.");

        var asset = workspace.Assets.Find(item => item.Id == order.AssetId) ?? throw Business("Không tìm thấy thiết bị.");
        var now = WorkspaceRules.Now();
        switch (action)
        {
            case "receive":
                Shape(values, []);
                if (order.Status != "Đã lên lịch" || order.AcceptedAt is not null)
                    throw Business("Phiếu đã nhận hoặc không còn chờ nhận.");
                order.AcceptedAt = now;
                MaintenanceHistory(workspace, order, actor, "Đã nhận phiếu", "Người được giao xác nhận nhận công việc.");
                break;
            case "start":
                Shape(values, []);
                StartMaintenance(workspace, order, asset, actor, now);
                break;
            case "cancel":
                Shape(values, []);
                if (order.Status != "Đã lên lịch")
                    throw Business("Chỉ hủy phiếu chưa bắt đầu.");
                order.Status = "Đã hủy";
                MaintenanceHistory(workspace, order, actor, "Đã hủy lịch", "Hồ sơ được giữ lại để đối chiếu.");
                break;
            case "complete":
                CompleteMaintenance(workspace, order, asset, values, actor, now);
                break;
        }
    }

    private static void AcceptMaintenance(WorkspaceData workspace, MaintenanceOrder order, JsonElement values, WorkspaceActor actor)
    {
        Shape(values, ["assigneeId", "supplierId", "plannedDate", "mode"], ["expectedReturnDate"]);
        if (order.Status != "Chờ tiếp nhận")
            throw Business("Yêu cầu không còn chờ tiếp nhận.");
        CheckRepairAsset(workspace, order.AssetId);
        SetAssignment(workspace, order, ReadAssignment(values), actor);
        order.Status = "Đã lên lịch";
        if (order.AssigneeId == actor.PersonId)
            order.AcceptedAt = WorkspaceRules.Now();
        MaintenanceHistory(workspace, order, actor, "Đã tiếp nhận yêu cầu",
            RepairMode(order) == "internal" ? "Lên lịch sửa nội bộ." : "Chọn đơn vị sửa chữa và lịch bàn giao.");
    }

    private static void ReassignMaintenance(WorkspaceData workspace, MaintenanceOrder order, JsonElement values, WorkspaceActor actor)
    {
        Shape(values, ["assigneeId"], ["supplierId"]);
        if (actor.Role != "admin")
            throw Business("Chỉ quản trị viên được phân công lại công việc.");
        if (order.Status is not ("Đã lên lịch" or "Đang xử lý"))
            throw Business("Chỉ phân công lại phiếu còn đang xử lý.");

        var assignee = CheckCode(ReadText(values, "assigneeId", 20));
        var supplier = ReadOptionalText(values, "supplierId", 20) ?? order.SupplierId;
        var mode = order.Mode ?? (supplier.Length == 0 ? "internal" : "external");
        if (!ValidAssignee(workspace, assignee, mode))
            throw Business("Chọn người phụ trách hợp lệ cho hướng xử lý.");
        if (mode == "external" && (supplier.Length == 0 ||
            !workspace.Suppliers.Any(item => item.Id == supplier && (item.Active != false || order.SupplierId == supplier))))
            throw Business("Phải chọn đơn vị sửa chữa đang hoạt động.");
        if (order.Status == "Đang xử lý" && order.SupplierId.Length > 0 && supplier != order.SupplierId)
            throw Business("Không đổi đơn vị sau khi đã bàn giao.");
        if (mode == "internal" && supplier.Length > 0)
            throw Business("Dùng thao tác chuyển đơn vị để lưu lý do và lịch sử sửa nội bộ.");

        if (order.AssigneeId != assignee && order.Status == "Đã lên lịch")
            order.AcceptedAt = null;
        order.AssigneeId = assignee;
        order.SupplierId = supplier;
        order.Mode = mode;
        MaintenanceHistory(workspace, order, actor, "Phân công lại", $"Người phụ trách: {assignee}.");
    }

    private static void EscalateMaintenance(WorkspaceData workspace, MaintenanceOrder order, JsonElement values, WorkspaceActor actor)
    {
        Shape(values, ["supplierId", "reason", "expectedReturnDate"]);
        if (!MayOperate(order, actor) || actor.Role != "staff")
            throw Business("Chỉ nhân viên được phân công mới có quyền chuyển đơn vị.");
        if (RepairMode(order) != "internal" || order.Status is not ("Đã lên lịch" or "Đang xử lý") || order.AcceptedAt is null)
            throw Business("Cần nhận phiếu sửa nội bộ còn đang mở trước khi chuyển đơn vị.");

        var supplier = CheckCode(ReadText(values, "supplierId", 20));
        var reason = ReadText(values, "reason", 1000, 1);
        var expected = ReadDay(values, "expectedReturnDate");
        if (!ActiveSupplier(workspace, supplier))
            throw Business("Chọn đơn vị sửa chữa đang hoạt động.");
        if (string.CompareOrdinal(expected, WorkspaceRepository.BusinessDay(WorkspaceRules.Now())) < 0)
            throw Business("Ngày nhận lại không được trước ngày chuyển đơn vị.");

        var asset = CheckRepairAsset(workspace, order.AssetId);
        if (WorkspaceRules.Held(workspace, order.AssetId) > 0)
            throw Business("Thiết bị đang được mượn, cần nhận trả trước khi gửi sửa.");
        if (WorkspaceRules.RepairInProgress(workspace, order.AssetId, order.Id))
            throw Business("Thiết bị đang có công việc bảo trì khác.");

        var now = WorkspaceRules.Now();
        order.Mode = "external";
        order.SupplierId = supplier;
        order.ExpectedReturnDate = expected;
        order.EscalationReason = reason;
        order.Status = "Đang xử lý";
        order.StartedAt ??= now;
        order.SentAt = now;
        asset.Condition = "Bảo trì";
        MaintenanceHistory(workspace, order, actor, "Chuyển đơn vị sửa chữa",
            $"Lý do: {reason}. Đơn vị: {supplier}. Dự kiến nhận: {expected}.");
    }

    private static void StartMaintenance(WorkspaceData workspace, MaintenanceOrder order, Asset asset, WorkspaceActor actor, string now)
    {
        if (order.Status != "Đã lên lịch")
            throw Business("Chỉ bắt đầu phiếu đã lên lịch.");
        if (!asset.Active)
            throw Business("Thiết bị đã ngừng sử dụng.");
        if (WorkspaceRules.Held(workspace, asset.Id) > 0)
            throw Business("Thiết bị đang được mượn. Cần nhận trả trước khi sửa.");
        if (order.AcceptedAt is null)
            throw Business("Cần nhận phiếu trước khi bắt đầu.");
        var external = RepairMode(order) == "external";
        if (external && !ActiveSupplier(workspace, order.SupplierId))
            throw Business("Cần chọn đơn vị sửa chữa đang hoạt động trước khi bàn giao.");
        if (WorkspaceRules.RepairInProgress(workspace, asset.Id, order.Id))
            throw Business("Thiết bị đang có công việc bảo trì khác.");

        order.Status = "Đang xử lý";
        order.StartedAt = now;
        asset.Condition = "Bảo trì";
        if (external)
            order.SentAt = now;
        MaintenanceHistory(workspace, order, actor, external ? "Đã gửi đơn vị sửa chữa" : "Bắt đầu sửa nội bộ",
            external ? $"Đơn vị: {order.SupplierId}. Dự kiến nhận lại: {order.ExpectedReturnDate ?? "Chưa cập nhật"}."
                : "Nhân viên đang kiểm tra và sửa thiết bị.");
    }

    private static void CompleteMaintenance(WorkspaceData workspace, MaintenanceOrder order, Asset asset,
        JsonElement values, WorkspaceActor actor, string now)
    {
        Shape(values, ["cost", "result", "outcome"]);
        var costElement = Member(values, "cost");
        if (costElement.ValueKind != JsonValueKind.Number || !costElement.TryGetDecimal(out var cost) || cost is < 0 or > 1_000_000_000_000m)
            throw Business("Chi phí phải từ 0 đến 1.000 tỷ đồng.");
        var result = ReadText(values, "result", 1000, 1);
        var outcome = ReadText(values, "outcome", 20);
        ValidateChoice(outcome, "Tốt", "Hỏng");
        if (order.Status != "Đang xử lý")
            throw Business("Chỉ nghiệm thu công việc đang xử lý.");
        var external = RepairMode(order) == "external";
        if (external && !workspace.Suppliers.Any(item => item.Id == order.SupplierId))
            throw Business("Phiếu chưa có đơn vị sửa chữa.");

        order.Status = "Hoàn tất";
        order.CompletedAt = now;
        order.Cost = cost;
        order.Result = result;
        order.Outcome = outcome;
        asset.Condition = outcome;
        MaintenanceHistory(workspace, order, actor, "Hoàn tất bảo trì",
            $"{(external ? "Đã nhận lại từ đơn vị" : "Sửa nội bộ")}. Kết quả: {result} · {outcome}.");
    }

    private static Assignment ReadAssignment(JsonElement value)
    {
        var mode = ReadText(value, "mode", 20);
        ValidateChoice(mode, "internal", "external");
        var expected = Member(value, "expectedReturnDate").ValueKind == JsonValueKind.Undefined ? null : ReadDay(value, "expectedReturnDate");
        return new Assignment(CheckCode(ReadText(value, "assigneeId", 20)), ReadText(value, "supplierId", 20),
            ReadDay(value, "plannedDate"), mode, expected);
    }

    private static void SetAssignment(WorkspaceData workspace, MaintenanceOrder order, Assignment assignment, WorkspaceActor actor)
    {
        if (!ValidAssignee(workspace, assignment.AssigneeId, assignment.Mode))
            throw Business("Sửa nội bộ phải giao nhân viên thiết bị; gửi ngoài cần người theo dõi đang hoạt động.");
        if (actor.Role == "staff" && assignment.AssigneeId != actor.PersonId)
            throw Business("Nhân viên nhận việc phải tự theo dõi, không chuyển cho nhân viên khác.");
        if (assignment.Mode == "external")
        {
            if (!ActiveSupplier(workspace, assignment.SupplierId))
                throw Business("Phải chọn đơn vị sửa chữa đang hoạt động.");
            if (assignment.ExpectedReturnDate is null)
                throw Business("Nhập ngày dự kiến nhận lại.");
            if (string.CompareOrdinal(assignment.ExpectedReturnDate, assignment.PlannedDate) < 0)
                throw Business("Ngày nhận lại phải từ ngày dự kiến xử lý trở đi.");
        }
        else if (assignment.SupplierId.Length > 0)
            throw Business("Phiếu sửa nội bộ không chọn đơn vị sửa chữa.");

        order.AssigneeId = assignment.AssigneeId;
        order.SupplierId = assignment.SupplierId;
        order.PlannedDate = assignment.PlannedDate;
        order.Mode = assignment.Mode;
        order.ExpectedReturnDate = assignment.ExpectedReturnDate;
    }

    private static bool ValidAssignee(WorkspaceData workspace, string id, string mode) => workspace.People.Any(person =>
        person.Id == id && person.Enabled && (mode == "internal" ? person.Role == "staff" : person.Role is "staff" or "admin"));

    private static bool ActiveSupplier(WorkspaceData workspace, string id) =>
        id.Length > 0 && workspace.Suppliers.Any(item => item.Id == id && item.Active != false);

    private static Asset CheckRepairAsset(WorkspaceData workspace, string id) =>
        workspace.Assets.Find(asset => asset.Id == id && asset.Active) ?? throw Business("Chọn thiết bị đang được quản lý.");

    private static string RepairMode(MaintenanceOrder order) => order.Mode ?? (order.SupplierId.Length > 0 ? "external" : "internal");

    private static bool MayOperate(MaintenanceOrder order, WorkspaceActor actor) =>
        order.AssigneeId == actor.PersonId && (actor.Role == "staff" || actor.Role == "admin" && RepairMode(order) == "external");

    private static bool ActiveActor(WorkspaceData workspace, WorkspaceActor actor) =>
        workspace.People.Any(person => person.Id == actor.PersonId && person.Enabled && person.Role == actor.Role);

    private static void AuthorizeMaintenance(WorkspaceData workspace, WorkspaceActor actor)
    {
        if (actor.Role == "lecturer" || !ActiveActor(workspace, actor))
            throw Business("Bạn không có quyền quản lý bảo trì.");
    }

    private static void MaintenanceHistory(WorkspaceData workspace, MaintenanceOrder order, WorkspaceActor actor, string action, string detail)
    {
        order.History ??= [];
        order.History.Add(new MaintenanceEvent(WorkspaceRules.Now(), actor.PersonId, action, detail));
        WorkspaceRules.Audit(workspace, $"{actor.PersonId} · {order.Id}: {action} · {detail}");
        var recipients = workspace.People.Where(person => person.Role == "admin").Select(person => person.Id)
            .Prepend(order.RequesterId).Prepend(order.AssigneeId);
        WorkspaceRules.Notify(workspace, recipients, actor.PersonId, $"{action} · {order.Id}",
            $"{order.AssetId} · {order.Title}. {detail}", "maintenance", "maintenance?view=" + Uri.EscapeDataString(order.Id));
    }
}
