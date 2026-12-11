namespace VanBan.Entities;

public sealed class WorkspaceData
{
    public List<Asset> Assets { get; set; } = [];
    public List<Room> Rooms { get; set; } = [];
    public List<CatalogEntry> Categories { get; set; } = [];
    public List<CatalogEntry> Suppliers { get; set; } = [];
    public List<Person> People { get; set; } = [];
    public List<Loan> Loans { get; set; } = [];
    public List<MaintenanceOrder> Maintenance { get; set; } = [];
    public List<WorkspaceNotification> Notifications { get; set; } = [];
    public List<AuditEntry> Audit { get; set; } = [];
}

public abstract record WorkspaceEntry
{
    public string Id { get; set; } = "";
}

public abstract record NamedEntry : WorkspaceEntry
{
    public string Name { get; set; } = "";
    public string Detail { get; set; } = "";
}

public sealed record Asset : WorkspaceEntry
{
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    public string Room { get; set; } = "";
    public string Supplier { get; set; } = "";
    public string Serial { get; set; } = "";
    public string Condition { get; set; } = "Tốt";
    public bool Active { get; set; }
    public int? Quantity { get; set; }
}

public sealed record Room : NamedEntry
{
    public string? Building { get; set; }
    public string? Floor { get; set; }
    public int? Capacity { get; set; }
    public string? RoomStatus { get; set; }
}

public sealed record CatalogEntry : NamedEntry
{
    public bool? Active { get; set; }
    public string? Code { get; set; }
    public string? Unit { get; set; }
    public int? WarrantyMonths { get; set; }
    public string? ContactName { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public string? Website { get; set; }
    public string? TaxCode { get; set; }
    public string? CreatedAt { get; set; }
    public string? UpdatedAt { get; set; }
}

public sealed record Person : NamedEntry
{
    public string Role { get; set; } = "staff";
    public bool Enabled { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public string? Position { get; set; }
    public string? Username { get; set; }
    public bool? HasAccount { get; set; }
}

public sealed record Loan : WorkspaceEntry
{
    public string BorrowerId { get; set; } = "";
    public string Borrower { get; set; } = "";
    public string Purpose { get; set; } = "";
    public string Date { get; set; } = "";
    public string Due { get; set; } = "";
    public string Status { get; set; } = "Chờ duyệt";
    public List<LoanItem> Items { get; set; } = [];
    public string? HandedAt { get; set; }
    public string? CreatedAt { get; set; }
}

public sealed record LoanItem(string AssetId, string? ReturnedAt = null, string? Condition = null)
{
    public string? ReturnedAt { get; set; } = ReturnedAt;
    public string? Condition { get; set; } = Condition;
}

public sealed record MaintenanceOrder : WorkspaceEntry
{
    public string? RequesterId { get; set; }
    public string AssetId { get; set; } = "";
    public string Title { get; set; } = "";
    public string Type { get; set; } = "Sửa chữa";
    public string PlannedDate { get; set; } = "";
    public string AssigneeId { get; set; } = "";
    public string SupplierId { get; set; } = "";
    public string Notes { get; set; } = "";
    public string Status { get; set; } = "";
    public string CreatedAt { get; set; } = "";
    public string? StartedAt { get; set; }
    public string? CompletedAt { get; set; }
    public decimal? Cost { get; set; }
    public string? Result { get; set; }
    public string? Outcome { get; set; }
    public string? Mode { get; set; }
    public string? AcceptedAt { get; set; }
    public string? SentAt { get; set; }
    public string? ExpectedReturnDate { get; set; }
    public string? EscalationReason { get; set; }
    public List<MaintenanceEvent>? History { get; set; }
}

public sealed record MaintenanceEvent(string At, string ActorId, string Action, string Detail);
public sealed record AuditEntry(Guid Id, string At, string Message);

public sealed record WorkspaceNotification : WorkspaceEntry
{
    public string RecipientId { get; set; } = "";
    public string Title { get; set; } = "";
    public string Message { get; set; } = "";
    public string Category { get; set; } = "system";
    public string Href { get; set; } = "notifications";
    public string CreatedAt { get; set; } = "";
    public string? ReadAt { get; set; }
}
