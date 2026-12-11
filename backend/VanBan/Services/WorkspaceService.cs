using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using VanBan.Entities;
using VanBan.Repositories;

namespace VanBan.Services;

public sealed partial class WorkspaceService(IWorkspaceRepository repository, WorkspaceOptions options) : IWorkspaceService
{
    private static readonly Regex TokenFormat = new(@"\A[a-f0-9]{64}\z");
    private static readonly Regex IdempotencyKeyFormat = new(@"\A[A-Za-z0-9._:-]{8,100}\z");
    private static readonly byte[] CredentialRequestKey = RandomNumberGenerator.GetBytes(32);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        PropertyNameCaseInsensitive = false
    };

    public Task CheckReadyAsync(CancellationToken cancellationToken) => repository.CheckReadyAsync(cancellationToken);

    public async Task<WorkspaceSnapshot> GetAsync(WorkspaceRequest request, CancellationToken cancellationToken)
    {
        return await repository.ReadAsync(async sql =>
        {
            var actor = await AuthenticateAsync(sql, request, false);
            return Snapshot(await repository.LoadAsync(sql, actor), actor);
        }, cancellationToken);
    }

    public async Task<WorkspaceLogin> LoginAsync(JsonElement input, string ipAddress, CancellationToken cancellationToken)
    {
        Shape(input, ["username", "password"]);
        var username = ReadText(input, "username", 150, 1).ToLowerInvariant();
        var password = ReadText(input, "password", 128, 1, trim: false);

        var allowed = await repository.WriteAsync(async sql =>
        {
            var allowed = true;
            foreach (var (value, maximum) in new[] { ("workspace-ip:" + ipAddress, 30), ("workspace-login:" + username, 10) })
            {
                var attempts = await repository.RecordLoginAttemptAsync(sql, WorkspacePasswords.HashToken(value));
                allowed &= attempts <= maximum;
            }

            return allowed;
        }, cancellationToken);
        if (!allowed)
            throw new WorkspaceException(429, "LOGIN_RATE_LIMIT", "Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.");

        var account = await repository.ReadAsync(sql => repository.FindCredentialAsync(sql, username), cancellationToken);
        if (account is null || !WorkspacePasswords.Matches(password, account.PasswordHash))
            throw new WorkspaceException(401, "INVALID_CREDENTIALS", "Tài khoản hoặc mật khẩu không đúng.");

        var token = WorkspacePasswords.Token();
        var sessionId = Guid.NewGuid();
        var csrf = WorkspacePasswords.Token();
        var expires = DateTimeOffset.UtcNow.AddHours(options.SessionHours);
        var actor = await repository.WriteAsync(async sql =>
        {
            var fresh = await repository.FindPasswordHashAsync(sql, account.AccountCode);
            if (fresh != account.PasswordHash)
                throw new WorkspaceException(401, "INVALID_CREDENTIALS", "Tài khoản đã thay đổi. Vui lòng thử lại.");

            await repository.CreateSessionAsync(sql, sessionId, account.AccountCode,
                WorkspacePasswords.HashToken(token), csrf, expires);
            return await ActorAsync(sql, sessionId);
        }, cancellationToken);
        var snapshot = await repository.ReadAsync(async sql => Snapshot(await repository.LoadAsync(sql, actor), actor), cancellationToken);
        return new WorkspaceLogin(token, snapshot);
    }

    public async Task LogoutAsync(WorkspaceRequest request, CancellationToken cancellationToken)
    {
        await repository.WriteAsync(async sql =>
        {
            var actor = await AuthenticateAsync(sql, request, true);
            return await repository.RevokeSessionAsync(sql, actor.SessionId);
        }, cancellationToken);
    }

    public async Task ChangePasswordAsync(WorkspaceRequest request, JsonElement input, CancellationToken cancellationToken)
    {
        Shape(input, ["currentPassword", "newPassword"]);
        var current = ReadText(input, "currentPassword", 128, trim: false);
        var password = ReadText(input, "newPassword", 128, 12, trim: false);
        var (actor, previous) = await repository.ReadAsync(async sql =>
        {
            var actor = await AuthenticateAsync(sql, request, true);
            var passwordHash = await repository.FindPasswordHashAsync(sql, actor.AccountCode);
            return (actor, passwordHash);
        }, cancellationToken);

        if (previous is null || !WorkspacePasswords.Matches(current, previous))
            throw new WorkspaceException(422, "PASSWORD_INVALID", "Mật khẩu hiện tại không đúng.");
        if (current == password)
            throw new WorkspaceException(422, "PASSWORD_UNCHANGED", "Mật khẩu mới cần khác mật khẩu cũ.");

        var encoded = WorkspacePasswords.Create(password);
        await repository.WriteAsync(async sql =>
        {
            await ActorAsync(sql, actor.SessionId);
            var fresh = await repository.FindPasswordHashAsync(sql, actor.AccountCode);
            if (fresh != previous)
                throw new WorkspaceException(409, "PASSWORD_CHANGED", "Mật khẩu đã thay đổi. Vui lòng đăng nhập lại.");

            await repository.StoreNewPasswordAsync(sql, actor.AccountCode, encoded);
            return await repository.RevokeAccountSessionsAsync(sql, actor.AccountCode);
        }, cancellationToken);
    }

    private async Task<WorkspaceActor> AuthenticateAsync(SqlWorkspaceSession sql, WorkspaceRequest request, bool write)
    {
        if (request.Token is null || !TokenFormat.IsMatch(request.Token))
            throw new WorkspaceException(401, "UNAUTHENTICATED", "Vui lòng đăng nhập.");

        var sessionId = await repository.FindSessionIdAsync(sql, WorkspacePasswords.HashToken(request.Token));
        if (sessionId is null)
            throw new WorkspaceException(401, "UNAUTHENTICATED", "Vui lòng đăng nhập lại.");

        var actor = await ActorAsync(sql, sessionId.Value);
        if (write && !CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(request.CsrfToken), Encoding.UTF8.GetBytes(actor.CsrfToken)))
            throw new WorkspaceException(403, "CSRF_REJECTED", "Mã CSRF không hợp lệ.");

        return actor;
    }

    private async Task<WorkspaceActor> ActorAsync(SqlWorkspaceSession sql, Guid sessionId) =>
        await repository.FindActiveActorAsync(sql, sessionId)
        ?? throw new WorkspaceException(401, "UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn hoặc tài khoản bị khóa.");

    private static string Revision(WorkspaceData data) => WorkspacePasswords.HashToken(JsonSerializer.Serialize(data, Json));

    private static WorkspaceSnapshot Snapshot(WorkspaceData data, WorkspaceActor actor)
    {
        var revision = Revision(data);
        if (actor.MustChangePassword)
            data = new WorkspaceData { People = data.People.Where(person => person.Id == actor.PersonId).ToList() };
        else if (actor.Role == "lecturer")
        {
            data.Loans = data.Loans.Where(loan => loan.BorrowerId == actor.PersonId).ToList();
            data.Maintenance = data.Maintenance.Where(order => order.RequesterId == actor.PersonId).ToList();
            data.Audit = [];
            data.Suppliers = data.Suppliers.Select(entry => new CatalogEntry { Id = entry.Id, Name = entry.Name, Active = entry.Active }).ToList();
            data.People = data.People.Where(person => person.Id == actor.PersonId || person.Role != "lecturer")
                .Select(person => person.Id == actor.PersonId ? person : new Person
                {
                    Id = person.Id, Name = person.Name, Role = person.Role, Enabled = person.Enabled
                }).ToList();
        }

        return new WorkspaceSnapshot(data, revision, new WorkspaceSession(actor.PersonId, actor.ExpiresAt.ToUnixTimeMilliseconds()),
            actor.CsrfToken, actor.MustChangePassword);
    }
}
