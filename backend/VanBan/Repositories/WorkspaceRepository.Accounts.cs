using VanBan.Entities;

namespace VanBan.Repositories;

public sealed partial class WorkspaceRepository
{
    public async Task<int> RecordLoginAttemptAsync(SqlWorkspaceSession session, string key)
    {
        var row = await session.FindAsync("""
            IF EXISTS(SELECT 1 FROM [app].workspace_login_limits WHERE [key]=@p0)
                UPDATE [app].workspace_login_limits
                SET attempts=CASE WHEN reset_at<=SYSUTCDATETIME() THEN 1 ELSE attempts+1 END,
                    reset_at=CASE WHEN reset_at<=SYSUTCDATETIME() THEN DATEADD(minute,15,SYSUTCDATETIME()) ELSE reset_at END
                WHERE [key]=@p0;
            ELSE
                INSERT INTO [app].workspace_login_limits([key],attempts,reset_at)
                VALUES(@p0,1,DATEADD(minute,15,SYSUTCDATETIME()));
            SELECT attempts FROM [app].workspace_login_limits WHERE [key]=@p0;
            """, key);
        return (int)row!.Value("attempts")!;
    }

    public async Task<WorkspaceCredential?> FindCredentialAsync(SqlWorkspaceSession session, string username)
    {
        var accounts = await session.QueryAsync("""
            SELECT t.MaTK,t.MatKhau,t.TrangThai,n.TrangThai AS EmployeeStatus
            FROM [legacy].TaiKhoan t LEFT JOIN [legacy].NhanVien n ON n.MaNV=t.MaNV
            WHERE LOWER(t.TenDangNhap)=@p0 OR LOWER(t.MaTK)=@p0 OR LOWER(t.MaNV)=@p0 OR LOWER(n.Email)=@p0
            """, username);
        if (accounts.Count != 1 || !IsAccountActive(accounts[0]))
            return null;
        return new WorkspaceCredential(accounts[0].Text("MaTK"), accounts[0].Text("MatKhau"));
    }

    public async Task<string?> FindPasswordHashAsync(SqlWorkspaceSession session, string accountCode) =>
        (await session.FindAsync("SELECT MatKhau FROM [legacy].TaiKhoan WHERE MaTK=@p0", accountCode))
            ?.OptionalText("MatKhau");

    public Task CreateSessionAsync(SqlWorkspaceSession session, Guid sessionId, string accountCode,
        string tokenHash, string csrfToken, DateTimeOffset expiresAt) =>
        session.ExecuteAsync("""
            INSERT INTO [app].workspace_sessions(id,account_code,token_hash,csrf,expires_at)
            VALUES(@p0,@p1,@p2,@p3,@p4)
            """, sessionId, accountCode, tokenHash, csrfToken, expiresAt);

    public async Task<Guid?> FindSessionIdAsync(SqlWorkspaceSession session, string tokenHash) =>
        (Guid?)(await session.FindAsync("SELECT id FROM [app].workspace_sessions WHERE token_hash=@p0", tokenHash))
            ?.Value("id");

    public async Task<WorkspaceActor?> FindActiveActorAsync(SqlWorkspaceSession session, Guid sessionId)
    {
        var row = await session.FindAsync("""
            SELECT s.id,s.csrf,s.expires_at,t.MaTK,t.MaNV,t.VaiTro,t.TrangThai,n.TrangThai AS EmployeeStatus
            FROM [app].workspace_sessions s JOIN [legacy].TaiKhoan t ON t.MaTK=s.account_code
            LEFT JOIN [legacy].NhanVien n ON n.MaNV=t.MaNV
            WHERE s.id=@p0 AND s.revoked_at IS NULL AND s.expires_at>SYSUTCDATETIME()
            """, sessionId);
        if (row is null || !IsAccountActive(row))
            return null;

        var accountCode = row.Text("MaTK");
        var metadata = await ReadMetadataAsync(session, "accounts", accountCode);
        return new WorkspaceActor(accountCode, row.OptionalText("MaNV") ?? accountCode,
            RoleOf(row.Text("VaiTro")), sessionId, row.Text("csrf"),
            (DateTimeOffset)row.Value("expires_at")!, metadata["mustChangePassword"]?.GetValue<bool>() ?? false);
    }

    public Task<int> RevokeSessionAsync(SqlWorkspaceSession session, Guid sessionId) =>
        session.ExecuteAsync("UPDATE [app].workspace_sessions SET revoked_at=SYSUTCDATETIME() WHERE id=@p0", sessionId);

    public Task<int> RevokeAccountSessionsAsync(SqlWorkspaceSession session, string accountCode) =>
        session.ExecuteAsync("UPDATE [app].workspace_sessions SET revoked_at=SYSUTCDATETIME() WHERE account_code=@p0", accountCode);

    public async Task StoreNewPasswordAsync(SqlWorkspaceSession session, string accountCode, string passwordHash)
    {
        await session.ExecuteAsync("UPDATE [legacy].TaiKhoan SET MatKhau=@p1 WHERE MaTK=@p0", accountCode, passwordHash);
        await WriteMetadataAsync(session, "accounts", accountCode, new { mustChangePassword = false });
    }

    public async Task<WorkspaceAccountLink?> FindPersonAccountAsync(SqlWorkspaceSession session, string personId)
    {
        var row = await session.FindAsync("""
            SELECT MaTK,MaNV FROM [legacy].TaiKhoan WHERE MaNV=@p0 OR (MaNV IS NULL AND MaTK=@p0)
            """, personId);
        return row is null ? null : new WorkspaceAccountLink(row.Text("MaTK"), row.OptionalText("MaNV"));
    }

    public async Task<bool> UsernameExistsAsync(SqlWorkspaceSession session, string username, string? existingAccountCode) =>
        await session.FindAsync("SELECT MaTK FROM [legacy].TaiKhoan WHERE LOWER(TenDangNhap)=LOWER(@p0) AND MaTK<>@p1",
            username, existingAccountCode ?? "") is not null;

    public async Task SaveAccountAsync(SqlWorkspaceSession session, string accountCode, string? employeeId,
        Person person, string username, string passwordHash)
    {
        await SaveRecordAsync(session, "TaiKhoan", "MaTK", accountCode, new()
        {
            ["TenDangNhap"] = username, ["MatKhau"] = passwordHash, ["HoTen"] = person.Name,
            ["VaiTro"] = RoleLabel(person.Role), ["TrangThai"] = person.Enabled ? "Hoạt động" : "Khóa",
            ["MaNV"] = employeeId
        });
        await WriteMetadataAsync(session, "accounts", accountCode, new { mustChangePassword = true });
    }

    public async Task<string?> FindCommandHashAsync(SqlWorkspaceSession session, string accountCode, string key) =>
        (await session.FindAsync("""
            SELECT request_hash FROM [app].workspace_requests WHERE account_code=@p0 AND [key]=@p1
            """, accountCode, key))?.OptionalText("request_hash");

    public Task<int> RecordCommandAsync(SqlWorkspaceSession session, string accountCode, string key, string hash) =>
        session.ExecuteAsync("""
            INSERT INTO [app].workspace_requests(account_code,[key],request_hash) VALUES(@p0,@p1,@p2)
            """, accountCode, key, hash);

    private static bool IsAccountActive(SqlRow row) => row.Text("TrangThai") == "Hoạt động"
        && row.OptionalText("EmployeeStatus") is null or "" or "Đang làm việc";
}
