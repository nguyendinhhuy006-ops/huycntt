using System.Text.Json;
using VanBan.Entities;

namespace VanBan.Services;

public sealed record WorkspaceRequest(string? Token, string CsrfToken, string IdempotencyKey);
public sealed record WorkspaceSession(string PersonId, long ExpiresAt);
public sealed record WorkspaceSnapshot(WorkspaceData Database, string Revision, WorkspaceSession Session, string CsrfToken,
    bool MustChangePassword, string Source = "SQL Server · bảng cũ");
public sealed record WorkspaceLogin(string Token, WorkspaceSnapshot Workspace);

public interface IWorkspaceService
{
    Task<WorkspaceLogin> LoginAsync(JsonElement input, string ipAddress, CancellationToken cancellationToken);
    Task<WorkspaceSnapshot> GetAsync(WorkspaceRequest request, CancellationToken cancellationToken);
    Task<WorkspaceSnapshot> CommandAsync(WorkspaceRequest request, JsonElement input, CancellationToken cancellationToken);
    Task ChangePasswordAsync(WorkspaceRequest request, JsonElement input, CancellationToken cancellationToken);
    Task LogoutAsync(WorkspaceRequest request, CancellationToken cancellationToken);
    Task CheckReadyAsync(CancellationToken cancellationToken);
}
