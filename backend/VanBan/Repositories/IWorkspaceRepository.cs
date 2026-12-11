using VanBan.Entities;

namespace VanBan.Repositories;

public interface IWorkspaceRepository
{
    Task<T> ReadAsync<T>(Func<SqlWorkspaceSession, Task<T>> work, CancellationToken cancellationToken);
    Task<T> WriteAsync<T>(Func<SqlWorkspaceSession, Task<T>> work, CancellationToken cancellationToken);
    Task<WorkspaceData> LoadAsync(SqlWorkspaceSession session, WorkspaceActor actor);
    Task SaveAsync(SqlWorkspaceSession session, WorkspaceData before, WorkspaceData after, WorkspaceActor actor);
    Task CheckReadyAsync(CancellationToken cancellationToken);

    Task<int> RecordLoginAttemptAsync(SqlWorkspaceSession session, string key);
    Task<WorkspaceCredential?> FindCredentialAsync(SqlWorkspaceSession session, string username);
    Task<string?> FindPasswordHashAsync(SqlWorkspaceSession session, string accountCode);
    Task CreateSessionAsync(SqlWorkspaceSession session, Guid sessionId, string accountCode,
        string tokenHash, string csrfToken, DateTimeOffset expiresAt);
    Task<Guid?> FindSessionIdAsync(SqlWorkspaceSession session, string tokenHash);
    Task<WorkspaceActor?> FindActiveActorAsync(SqlWorkspaceSession session, Guid sessionId);
    Task<int> RevokeSessionAsync(SqlWorkspaceSession session, Guid sessionId);
    Task<int> RevokeAccountSessionsAsync(SqlWorkspaceSession session, string accountCode);
    Task StoreNewPasswordAsync(SqlWorkspaceSession session, string accountCode, string passwordHash);

    Task<WorkspaceAccountLink?> FindPersonAccountAsync(SqlWorkspaceSession session, string personId);
    Task<bool> UsernameExistsAsync(SqlWorkspaceSession session, string username, string? existingAccountCode);
    Task SaveAccountAsync(SqlWorkspaceSession session, string accountCode, string? employeeId,
        Person person, string username, string passwordHash);

    Task<string?> FindCommandHashAsync(SqlWorkspaceSession session, string accountCode, string key);
    Task<int> RecordCommandAsync(SqlWorkspaceSession session, string accountCode, string key, string hash);
}
