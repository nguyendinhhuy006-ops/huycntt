using System.Globalization;

namespace VanBan.Entities;

internal static class WorkspaceRules
{
    public static string Now() => DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    public static bool Outstanding(Loan loan) => loan.Status is "Đang mượn" or "Trả một phần";

    public static int Held(WorkspaceData data, string id) => data.Loans.Where(Outstanding)
        .Sum(loan => loan.Items.Count(item => item.AssetId == id && item.ReturnedAt is null));

    public static bool Available(WorkspaceData data, string id) =>
        data.Assets.Find(item => item.Id == id) is { Active: true, Condition: "Tốt" } asset
        && (asset.Quantity ?? 1) > Held(data, id) && !RepairInProgress(data, id);

    public static bool RepairInProgress(WorkspaceData data, string id, string? except = null) =>
        data.Maintenance.Any(order => order.Id != except && order.AssetId == id && order.Status == "Đang xử lý");

    public static string AssetState(WorkspaceData data, Asset asset)
    {
        if (!asset.Active)
            return "Ngừng sử dụng";
        if (RepairInProgress(data, asset.Id))
            return "Bảo trì";
        if (asset.Condition != "Tốt")
            return asset.Condition;
        return Available(data, asset.Id) ? "Sẵn sàng" : "Đang mượn";
    }

    public static void Audit(WorkspaceData data, string message) => data.Audit.Insert(0, new AuditEntry(Guid.NewGuid(), Now(), message));

    public static void Notify(WorkspaceData data, IEnumerable<string?> recipients, string actorId,
        string title, string message, string category, string href)
    {
        var time = Now();
        var notices = recipients.Distinct().Where(id => id != actorId && data.People.Any(person => person.Id == id && person.Enabled))
            .Select(id => new WorkspaceNotification
            {
                Id = Guid.NewGuid().ToString(), RecipientId = id!, Title = title, Message = message,
                Category = category, Href = href, CreatedAt = time
            });
        data.Notifications.InsertRange(0, notices);
    }
}

