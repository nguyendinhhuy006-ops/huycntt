using System.Data;
using System.Globalization;
using Microsoft.Data.SqlClient;
using VanBan.Entities;

namespace VanBan.Repositories;

public sealed class SqlWorkspaceDatabase(string connectionString, WorkspaceOptions options)
{
    public WorkspaceOptions Options { get; } = options;

    public async Task<T> RunAsync<T>(Func<SqlWorkspaceSession, Task<T>> work, CancellationToken cancellationToken,
        IsolationLevel? isolation = null)
    {
        await using var connection = new SqlConnection(connectionString);
        await connection.OpenAsync(cancellationToken);
        if (isolation is null)
            return await work(new SqlWorkspaceSession(connection, null, Options, cancellationToken));

        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(isolation.Value, cancellationToken);
        try
        {
            var result = await work(new SqlWorkspaceSession(connection, transaction, Options, cancellationToken));
            await transaction.CommitAsync(cancellationToken);
            return result;
        }
        catch
        {
            try { await transaction.RollbackAsync(CancellationToken.None); }
            catch (Exception error) when (error is SqlException or InvalidOperationException) { }
            throw;
        }
    }
}

public sealed class SqlWorkspaceSession(SqlConnection connection, SqlTransaction? transaction,
    WorkspaceOptions options, CancellationToken cancellationToken)
{
    public async Task<int> ExecuteAsync(string statement, params object?[] values)
    {
        await using var command = CreateCommand(statement, values);
        return await command.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task<List<SqlRow>> QueryAsync(string statement, params object?[] values)
    {
        await using var command = CreateCommand(statement, values);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var rows = new List<SqlRow>();
        do
        {
            while (await reader.ReadAsync(cancellationToken))
            {
                var row = new SqlRow();
                for (var i = 0; i < reader.FieldCount; i++)
                    row.Add(reader.GetName(i), reader.IsDBNull(i) ? null : reader.GetValue(i));
                rows.Add(row);
            }
        } while (await reader.NextResultAsync(cancellationToken));

        return rows;
    }

    public async Task<SqlRow?> FindAsync(string statement, params object?[] values) =>
        (await QueryAsync(statement, values)).FirstOrDefault();

    private SqlCommand CreateCommand(string statement, object?[] values)
    {
        var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandTimeout = 15;
        command.CommandText = """
            SET ANSI_NULLS ON; SET QUOTED_IDENTIFIER ON; SET ANSI_PADDING ON; SET ANSI_WARNINGS ON;
            SET CONCAT_NULL_YIELDS_NULL ON; SET ARITHABORT ON; SET NUMERIC_ROUNDABORT OFF;

            """ + statement.Replace("[app]", "[" + options.SupportSchema + "]", StringComparison.Ordinal)
                .Replace("[legacy]", "[" + options.LegacySchema + "]", StringComparison.Ordinal);
        for (var i = 0; i < values.Length; i++)
        {
            var name = "@p" + i;
            if (values[i] is null)
                command.Parameters.Add(name, SqlDbType.NVarChar, -1).Value = DBNull.Value;
            else
                command.Parameters.AddWithValue(name, values[i]!);
        }

        return command;
    }
}

public sealed class SqlRow : Dictionary<string, object?>
{
    public object? Value(string name) => TryGetValue(name, out var value) ? value : null;

    public string? OptionalText(string name) =>
        Value(name) is { } value ? Convert.ToString(value, CultureInfo.InvariantCulture) : null;

    public string Text(string name) => OptionalText(name) ?? "";
}

