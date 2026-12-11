using VanBan.Entities;
using VanBan.Migrations;
using VanBan.Repositories;
using VanBan.Services;

var migrate = args.Contains("--migrate");
var builder = WebApplication.CreateBuilder(args.Where(argument => argument != "--migrate").ToArray());
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 128 * 1024);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
    throw new InvalidOperationException("Cần cấu hình ConnectionStrings:DefaultConnection.");

var workspace = builder.Configuration.GetSection("Workspace").Get<WorkspaceOptions>() ?? new WorkspaceOptions();
workspace.Validate(builder.Environment);
builder.Services.AddSingleton(workspace);
builder.Services.AddSingleton(new SqlWorkspaceDatabase(connectionString, workspace));
builder.Services.AddScoped<IWorkspaceRepository, WorkspaceRepository>();
builder.Services.AddScoped<IWorkspaceService, WorkspaceService>();
builder.Services.AddControllers()
    .AddJsonOptions(options => options.JsonSerializerOptions.DefaultIgnoreCondition =
        System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)
    .ConfigureApiBehaviorOptions(options => options.InvalidModelStateResponseFactory = _ =>
        new Microsoft.AspNetCore.Mvc.UnprocessableEntityObjectResult(new
        {
            error = new { code = "VALIDATION_ERROR", message = "Dữ liệu gửi lên không hợp lệ." }
        }));
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(workspace.FrontendOrigin)
    .WithMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
    .WithHeaders("Content-Type", "X-CSRF-Token", "Idempotency-Key")
    .AllowCredentials()));

var app = builder.Build();
if (migrate)
{
    await WorkspaceMigration.ApplyAsync(app.Services.GetRequiredService<SqlWorkspaceDatabase>());
    return;
}

app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";
    context.Response.Headers["X-Request-Id"] = context.TraceIdentifier;
    context.Response.Headers.XContentTypeOptions = "nosniff";

    try
    {
        if (!HttpMethods.IsGet(context.Request.Method)
            && !HttpMethods.IsHead(context.Request.Method)
            && !HttpMethods.IsOptions(context.Request.Method))
        {
            var origin = context.Request.Headers.Origin.ToString();
            var localOrigin = app.Environment.IsDevelopment() && origin == "http://127.0.0.1:3001";
            if (context.Request.Headers["Sec-Fetch-Site"] == "cross-site"
                || (!string.IsNullOrEmpty(origin) && origin != workspace.FrontendOrigin && !localOrigin))
                throw new WorkspaceException(403, "ORIGIN_REJECTED", "Nguồn truy cập không được phép.");
        }

        await next();
    }
    catch (WorkspaceException error)
    {
        context.Response.StatusCode = error.Status;
        await context.Response.WriteAsJsonAsync(new { error = new { code = error.Code, message = error.Message } });
    }
    catch (Microsoft.Data.SqlClient.SqlException error)
    {
        app.Logger.LogError("Lỗi SQL Server {SqlErrorNumber} tại {RequestId}.", error.Number, context.TraceIdentifier);
        context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        await context.Response.WriteAsJsonAsync(new
        {
            error = new { code = "DATABASE_UNAVAILABLE", message = "Không thể hoàn thành yêu cầu với SQL Server." }
        });
    }
});

app.UseCors();
app.MapControllers();
await app.RunAsync();

