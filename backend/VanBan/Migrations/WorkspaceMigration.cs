using System.Data;
using System.Reflection;
using VanBan.Repositories;

namespace VanBan.Migrations;

public static class WorkspaceMigration
{
    public static async Task ApplyAsync(SqlWorkspaceDatabase database)
    {
        await using var stream = Assembly.GetExecutingAssembly()
            .GetManifestResourceStream("VanBan.Migrations.WorkspaceSupport.sql")
            ?? throw new InvalidOperationException("Thiếu SQL migration hỗ trợ workspace.");
        using var reader = new StreamReader(stream);
        var script = await reader.ReadToEndAsync();

        await database.RunAsync(async sql =>
        {
            // Dùng khóa của bản cũ để hai tiến trình migration không cập nhật schema đồng thời.
            await sql.ExecuteAsync("""
                DECLARE @result int;
                EXEC @result=sys.sp_getapplock @Resource=@p0,@LockMode='Exclusive',
                    @LockOwner='Transaction',@LockTimeout=15000;
                IF @result<0 THROW 51000,N'Không lấy được khóa migration.',1;
                """, $"SmartClassroom:{database.Options.SupportSchema}:migration");

            var schema = database.Options.SupportSchema;
            await sql.ExecuteAsync($"""
                IF SCHEMA_ID(N'{schema}') IS NULL EXEC(N'CREATE SCHEMA [{schema}] AUTHORIZATION dbo');
                IF OBJECT_ID(N'[app].app_write_lock', N'U') IS NULL
                    CREATE TABLE [app].app_write_lock(id int NOT NULL PRIMARY KEY CHECK(id=1));
                IF NOT EXISTS(SELECT 1 FROM [app].app_write_lock WITH (UPDLOCK,HOLDLOCK) WHERE id=1)
                    INSERT INTO [app].app_write_lock(id) VALUES(1);
                """);
            await sql.ExecuteAsync(script);
            await ExtendStatusesAsync(sql, database.Options.LegacySchema);
            await ResolveLoanOwnersAsync(sql);
            return true;
        }, CancellationToken.None, IsolationLevel.Serializable);

        Console.WriteLine("Đã áp dụng migration workspace trên SQL Server.");
    }

    private static async Task ExtendStatusesAsync(SqlWorkspaceSession sql, string legacySchema)
    {
        var statuses = new Dictionary<string, string[]>
        {
            ["MuonTra"] = ["N'Đã hủy'", "N'Trả một phần'"],
            ["BaoTri"] = ["N'Đã hủy'", "N'Chờ tiếp nhận'"],
            ["ThietBi"] = ["N'Ngừng sử dụng'"]
        };

        foreach (var (table, extraStatuses) in statuses)
        {
            var constraints = await sql.QueryAsync("""
                SELECT name,definition FROM sys.check_constraints
                WHERE parent_object_id=OBJECT_ID(@p0) AND definition LIKE '%TrangThai%'
                """, $"{legacySchema}.{table}");
            foreach (var constraint in constraints)
            {
                var definition = constraint.Text("definition");
                if (extraStatuses.All(status => definition.Contains(status, StringComparison.Ordinal)))
                    continue;

                var name = "[" + constraint.Text("name").Replace("]", "]]") + "]";
                await sql.ExecuteAsync($"""
                    ALTER TABLE [legacy].[{table}] DROP CONSTRAINT {name};
                    ALTER TABLE [legacy].[{table}] WITH CHECK ADD CONSTRAINT {name}
                        CHECK ({definition} OR TrangThai IN({string.Join(',', extraStatuses)}));
                    """);
            }
        }
    }

    private static Task ResolveLoanOwnersAsync(SqlWorkspaceSession sql) => sql.ExecuteAsync("""
        WITH existing_loans AS (
            SELECT COALESCE(JSON_VALUE(line.data, '$.groupId'), loan.MaMuonTra) AS loan_code,
                loan.NguoiMuon, ROW_NUMBER() OVER (
                    PARTITION BY COALESCE(JSON_VALUE(line.data, '$.groupId'), loan.MaMuonTra)
                    ORDER BY loan.MaMuonTra
                ) AS line_number
            FROM [legacy].MuonTra loan
            LEFT JOIN [app].workspace_meta line ON line.resource='loanLines' AND line.code=loan.MaMuonTra
        )
        SELECT loan.loan_code, CASE WHEN match_count=1 THEN account_id ELSE '' END AS borrower_id,
            CASE WHEN match_count=1 THEN 'legacy_unique_account_name' ELSE 'unresolved' END AS ownership_source
        INTO #loan_owners
        FROM existing_loans loan
        OUTER APPLY (
            SELECT COUNT(*) AS match_count, MAX(COALESCE(MaNV, MaTK)) AS account_id
            FROM [legacy].TaiKhoan
            WHERE LTRIM(RTRIM(HoTen)) COLLATE Latin1_General_100_BIN2
                = LTRIM(RTRIM(loan.NguoiMuon)) COLLATE Latin1_General_100_BIN2
        ) account
        WHERE loan.line_number=1;

        UPDATE meta
        SET data=JSON_MODIFY(JSON_MODIFY(meta.data,'$.borrowerId',owner.borrower_id),'$.ownershipSource',owner.ownership_source)
        FROM [app].workspace_meta meta JOIN #loan_owners owner ON owner.loan_code=meta.code
        WHERE meta.resource='loans'
            AND NOT EXISTS (SELECT 1 FROM OPENJSON(meta.data) WHERE [key]='borrowerId');

        INSERT INTO [app].workspace_meta(resource,code,data)
        SELECT 'loans',owner.loan_code,JSON_MODIFY(JSON_MODIFY(N'{}','$.borrowerId',owner.borrower_id),
            '$.ownershipSource',owner.ownership_source)
        FROM #loan_owners owner
        WHERE NOT EXISTS (
            SELECT 1 FROM [app].workspace_meta meta WHERE meta.resource='loans' AND meta.code=owner.loan_code
        );
        DROP TABLE #loan_owners;
        """);
}
