using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using VanBan.Entities;
using VanBan.Repositories;

namespace VanBan.Services;

public sealed partial class WorkspaceService
{
    private static void CreateLoan(WorkspaceData workspace, JsonElement input, WorkspaceActor actor)
    {
        Shape(input, ["id", "borrowerId", "purpose", "date", "due", "assetIds"]);
        var id = CheckCode(ReadText(input, "id", 20));
        var borrowerId = CheckCode(ReadText(input, "borrowerId", 20));
        var purpose = ReadText(input, "purpose", 500, 1);
        var date = ReadDateTime(input, "date");
        var due = ReadDateTime(input, "due");
        var assets = ReadCodeList(Member(input, "assetIds"), 100);
        if (actor.Role == "lecturer" && borrowerId != actor.PersonId)
            throw new WorkspaceException(403, "FORBIDDEN", "Giảng viên chỉ được mượn cho bản thân.");

        var borrower = workspace.People.Find(person => person.Id == borrowerId)
            ?? throw new WorkspaceException(422, "BORROWER_INVALID", "Không tìm thấy người mượn.");
        if (!borrower.Enabled)
            throw Business("Người mượn không tồn tại hoặc hồ sơ đã bị khóa.");
        if (workspace.Loans.Any(loan => loan.Id == id))
            throw new WorkspaceException(409, "CODE_EXISTS", "Mã phiếu đã tồn tại.");
        if (DateTimeOffset.Parse(due, CultureInfo.InvariantCulture) <= DateTimeOffset.Parse(date, CultureInfo.InvariantCulture))
            throw Business("Hạn trả phải sau thời gian nhận.");
        if (assets.Length == 0 || assets.Distinct().Count() != assets.Length)
            throw Business("Chọn thiết bị, không được trùng tài sản.");
        if (!assets.All(asset => WorkspaceRules.Available(workspace, asset)))
            throw Business("Một thiết bị đã không còn khả dụng.");

        var loan = new Loan
        {
            Id = id, BorrowerId = borrowerId, Borrower = borrower.Name, Purpose = purpose,
            Date = date, Due = due, CreatedAt = WorkspaceRules.Now(),
            Items = assets.Select(asset => new LoanItem(asset)).ToList()
        };
        workspace.Loans.Insert(0, loan);
        WorkspaceRules.Audit(workspace, $"Tạo yêu cầu {loan.Id} · {loan.Borrower}");
        WorkspaceRules.Notify(workspace, LoanRecipients(workspace, loan), actor.PersonId, $"Yêu cầu mượn mới · {loan.Id}",
            $"{loan.Borrower} · {loan.Purpose}", "loan", "loans/" + loan.Id);
    }

    private static void ApplyLoanAction(WorkspaceData workspace, string? id, JsonElement input, WorkspaceActor actor)
    {
        Shape(input, ["action"], ["items"]);
        var action = ReadText(input, "action", 20);
        ValidateChoice(action, "approve", "reject", "cancel", "handover", "return");
        var loan = workspace.Loans.Find(item => item.Id == id);
        if (loan is null || actor.Role == "lecturer" && loan.BorrowerId != actor.PersonId)
            throw new WorkspaceException(404, "NOT_FOUND", "Không tìm thấy phiếu.");
        if (actor.Role == "lecturer" && action != "cancel")
            throw Business("Bạn không có quyền thực hiện thao tác này.");

        var returned = ReadReturnedItems(Member(input, "items"));
        switch (action)
        {
            case "approve":
            case "reject":
                if (loan.Status != "Chờ duyệt")
                    throw Business("Phiếu không còn ở trạng thái chờ duyệt.");
                loan.Status = action == "approve" ? "Đã duyệt" : "Từ chối";
                break;
            case "cancel":
                if (loan.Status is not ("Chờ duyệt" or "Đã duyệt"))
                    throw Business("Chỉ có thể hủy phiếu trước khi bàn giao.");
                loan.Status = "Đã hủy";
                break;
            case "handover":
                if (loan.Status != "Đã duyệt")
                    throw Business("Cần duyệt phiếu trước khi bàn giao.");
                if (loan.Items.Any(item => !WorkspaceRules.Available(workspace, item.AssetId)))
                    throw Business("Thiết bị không còn khả dụng. Hãy kiểm tra lại trước khi bàn giao.");
                loan.Status = "Đang mượn";
                loan.HandedAt = WorkspaceRules.Now();
                break;
            case "return":
                ReturnItems(workspace, loan, returned);
                break;
        }
        WorkspaceRules.Audit(workspace, $"{WorkspaceRepository.RoleLabel(actor.Role)} cập nhật {loan.Id}: {loan.Status}");
        WorkspaceRules.Notify(workspace, LoanRecipients(workspace, loan), actor.PersonId, $"Cập nhật {loan.Id}: {loan.Status}",
            loan.Purpose, "loan", "loans/" + loan.Id);
    }

    private static void ReturnItems(WorkspaceData workspace, Loan loan, LoanItem[] returned)
    {
        if (!WorkspaceRules.Outstanding(loan))
            throw Business("Phiếu không ở trạng thái đang mượn.");
        if (returned.Length == 0)
            throw Business("Chọn ít nhất một thiết bị cần trả.");
        if (returned.Select(item => item.AssetId).Distinct().Count() != returned.Length)
            throw Business("Thiết bị trả bị trùng.");

        foreach (var item in returned)
        {
            var outstanding = loan.Items.Find(candidate => candidate.AssetId == item.AssetId && candidate.ReturnedAt is null)
                ?? throw Business("Thiết bị đã trả hoặc không thuộc phiếu.");
            outstanding.ReturnedAt = WorkspaceRules.Now();
            outstanding.Condition = item.Condition;
            if (workspace.Assets.Find(asset => asset.Id == item.AssetId) is { } asset)
                asset.Condition = item.Condition!;
        }
        loan.Status = loan.Items.All(item => item.ReturnedAt is not null) ? "Hoàn tất" : "Trả một phần";
    }

    private static LoanItem[] ReadReturnedItems(JsonElement input)
    {
        if (input.ValueKind == JsonValueKind.Undefined)
            return [];
        if (input.ValueKind != JsonValueKind.Array)
            throw InvalidData();

        return input.EnumerateArray().Select(item =>
        {
            Shape(item, ["assetId", "condition"]);
            var id = CheckCode(ReadText(item, "assetId", 20));
            var condition = ReadText(item, "condition", 20);
            ValidateChoice(condition, "Tốt", "Hỏng", "Bảo trì");
            return new LoanItem(id, Condition: condition);
        }).ToArray();
    }

    private static IEnumerable<string> LoanRecipients(WorkspaceData workspace, Loan loan) =>
        workspace.People.Where(person => person.Enabled && person.Role != "lecturer")
            .Select(person => person.Id).Prepend(loan.BorrowerId);

    private static string ReadDateTime(JsonElement input, string name)
    {
        var value = ReadText(input, name, 40);
        if (!Regex.IsMatch(value, @"\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})\z")
            || !DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            throw InvalidData();
        return value;
    }
}
