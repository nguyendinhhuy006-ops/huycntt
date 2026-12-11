using System.Text.RegularExpressions;

namespace VanBan.Entities;

public sealed class WorkspaceOptions
{
    public string LegacySchema { get; init; } = "dbo";
    public string SupportSchema { get; init; } = "app";
    public string FrontendOrigin { get; init; } = "http://127.0.0.1:5173";
    public int SessionHours { get; init; } = 8;
    public bool SecureCookie { get; set; }

    public void Validate(IHostEnvironment environment)
    {
        foreach (var schema in new[] { LegacySchema, SupportSchema })
        {
            if (!Regex.IsMatch(schema, @"\A[A-Za-z][A-Za-z0-9_]{0,63}\z"))
                throw new InvalidOperationException("Tên schema SQL Server không hợp lệ.");
        }

        if (!Uri.TryCreate(FrontendOrigin, UriKind.Absolute, out var origin)
            || origin.Scheme is not ("http" or "https")
            || origin.GetLeftPart(UriPartial.Authority) != FrontendOrigin)
            throw new InvalidOperationException("Workspace:FrontendOrigin cần là origin đầy đủ, không có đường dẫn.");

        if (SessionHours is < 1 or > 24)
            throw new InvalidOperationException("Workspace:SessionHours phải từ 1 đến 24.");

        if (!environment.IsDevelopment())
        {
            if (origin.Scheme != "https")
                throw new InvalidOperationException("FrontendOrigin của môi trường triển khai phải dùng HTTPS.");

            SecureCookie = true;
        }
    }
}

public sealed class WorkspaceException(int status, string code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
}

public sealed record WorkspaceActor(
    string AccountCode, string PersonId, string Role, Guid SessionId,
    string CsrfToken, DateTimeOffset ExpiresAt, bool MustChangePassword);
