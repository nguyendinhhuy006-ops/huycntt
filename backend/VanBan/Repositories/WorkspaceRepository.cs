using System.Data;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using VanBan.Entities;

namespace VanBan.Repositories;

public sealed partial class WorkspaceRepository(SqlWorkspaceDatabase database) : IWorkspaceRepository
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public Task<T> ReadAsync<T>(Func<SqlWorkspaceSession, Task<T>> work, CancellationToken cancellationToken) =>
        database.RunAsync(work, cancellationToken);

    public Task<T> WriteAsync<T>(Func<SqlWorkspaceSession, Task<T>> work, CancellationToken cancellationToken) =>
        database.RunAsync(async sql =>
        {
            var writeLock = await sql.FindAsync("SELECT id FROM [app].app_write_lock WITH (UPDLOCK,HOLDLOCK) WHERE id=1");
            if (writeLock is null)
                throw new WorkspaceException(503, "MIGRATION_REQUIRED", "Cần áp dụng migration của Smart Classroom.");
            return await work(sql);
        }, cancellationToken, IsolationLevel.Serializable);

    public async Task CheckReadyAsync(CancellationToken cancellationToken)
    {
        await ReadAsync(sql => sql.QueryAsync("""
            SELECT TOP (1) id FROM [app].app_write_lock;
            SELECT TOP (0) id FROM [app].workspace_sessions;
            SELECT TOP (0) MaTK FROM [legacy].TaiKhoan;
            """), cancellationToken);
    }

    private static async Task<JsonObject> ReadMetadataAsync(SqlWorkspaceSession sql, string resource, string code)
    {
        var row = await sql.FindAsync("SELECT data FROM [app].workspace_meta WHERE resource=@p0 AND code=@p1", resource, code);
        return ParseMetadata(row?.OptionalText("data"));
    }

    private static async Task WriteMetadataAsync(SqlWorkspaceSession sql, string resource, string code, object value)
    {
        await sql.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM [app].workspace_meta WHERE resource=@p0 AND code=@p1)
                UPDATE [app].workspace_meta SET data=@p2 WHERE resource=@p0 AND code=@p1;
            ELSE
                INSERT INTO [app].workspace_meta(resource,code,data) VALUES(@p0,@p1,@p2);
            """, resource, code, JsonSerializer.Serialize(value, Json));
    }

    private static async Task SaveRecordAsync(SqlWorkspaceSession sql, string table, string key, string code,
        Dictionary<string, object?> fields)
    {
        // Tên bảng/cột là hằng trong repository. Dữ liệu người dùng luôn truyền bằng tham số.
        var columns = fields.Keys.Select(field => "[" + field + "]").ToArray();
        var parameters = fields.Keys.Select((_, index) => "@p" + (index + 1)).ToArray();
        var setters = string.Join(", ", columns.Zip(parameters, (column, parameter) => column + "=" + parameter));
        await sql.ExecuteAsync($"""
            IF EXISTS (SELECT 1 FROM [legacy].[{table}] WHERE [{key}]=@p0)
                UPDATE [legacy].[{table}] SET {setters} WHERE [{key}]=@p0;
            ELSE
                INSERT INTO [legacy].[{table}] ([{key}],{string.Join(',', columns)})
                VALUES (@p0,{string.Join(',', parameters)});
            """, [code, .. fields.Values]);
    }

    private static JsonObject ParseMetadata(string? metadata) =>
        metadata is null ? new JsonObject() : JsonNode.Parse(metadata) as JsonObject ?? new JsonObject();

    private static T FromMetadata<T>(JsonObject metadata) where T : new() =>
        metadata.Deserialize<T>(Json) ?? new T();

    private static void Overlay(JsonObject destination, JsonObject source)
    {
        foreach (var pair in source)
            destination[pair.Key] = pair.Value?.DeepClone();
    }

    private static string SqlDate(SqlRow row, string field) => row.Value(field) switch
    {
        DateTime value => value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        DateTimeOffset value => value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        _ => row.Text(field) is { Length: >= 10 } text ? text[..10] : ""
    };

    internal static string BusinessDay(string? value)
    {
        if (value?.Length == 10)
            return value;
        return DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            ? date.ToOffset(TimeSpan.FromHours(7)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
            : "";
    }

    internal static string Timestamp(DateTimeOffset date) =>
        date.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    internal static string RoleOf(string value) => value switch
    {
        "Quản trị viên" => "admin",
        "Giảng viên" => "lecturer",
        _ => "staff"
    };

    internal static string RoleLabel(string value) => value switch
    {
        "admin" => "Quản trị viên",
        "lecturer" => "Giảng viên",
        _ => "Nhân viên"
    };
}
