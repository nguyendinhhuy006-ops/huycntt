namespace VanBan.Entities;

public sealed record WorkspaceCredential(string AccountCode, string PasswordHash);
public sealed record WorkspaceAccountLink(string AccountCode, string? EmployeeId);
