using Microsoft.AspNetCore.Mvc;
using System.Text.Json;
using VanBan.Entities;
using VanBan.Services;

namespace VanBan.Controllers;

[ApiController]
[Route("api/v1/workspace")]
public sealed class WorkspaceController(IWorkspaceService service, WorkspaceOptions options) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken) =>
        Ok(new { data = await service.GetAsync(WorkspaceRequest(), cancellationToken) });

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] JsonElement input, CancellationToken cancellationToken)
    {
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        var result = await service.LoginAsync(input, ip, cancellationToken);
        var cookie = SessionCookie();
        cookie.MaxAge = TimeSpan.FromHours(options.SessionHours);
        Response.Cookies.Append("sc_session", result.Token, cookie);
        return Ok(new { data = result.Workspace });
    }

    [HttpPost("commands")]
    public async Task<IActionResult> Command([FromBody] JsonElement input, CancellationToken cancellationToken) =>
        Ok(new { data = await service.CommandAsync(WorkspaceRequest(), input, cancellationToken) });

    [HttpPut("password")]
    [HttpPost("password")]
    public async Task<IActionResult> ChangePassword([FromBody] JsonElement input, CancellationToken cancellationToken)
    {
        await service.ChangePasswordAsync(WorkspaceRequest(), input, cancellationToken);
        Response.Cookies.Delete("sc_session", SessionCookie());
        return Ok(new { data = new { success = true } });
    }

    [HttpDelete("logout")]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken cancellationToken)
    {
        await service.LogoutAsync(WorkspaceRequest(), cancellationToken);
        Response.Cookies.Delete("sc_session", SessionCookie());
        return Ok(new { data = new { success = true } });
    }

    private WorkspaceRequest WorkspaceRequest() => new(Request.Cookies["sc_session"],
        Request.Headers["X-CSRF-Token"].ToString(), Request.Headers["Idempotency-Key"].ToString());

    private CookieOptions SessionCookie() => new()
    {
        HttpOnly = true, Path = "/api", SameSite = SameSiteMode.Lax, Secure = options.SecureCookie
    };
}

[ApiController]
[Route("api/v1/health")]
public sealed class HealthController(IWorkspaceService service) : ControllerBase
{
    [HttpGet("live")]
    public IActionResult Live() => Ok(new { data = new { status = "ok" } });

    [HttpGet("ready")]
    public async Task<IActionResult> Ready(CancellationToken cancellationToken)
    {
        await service.CheckReadyAsync(cancellationToken);
        return Ok(new { data = new { status = "ready" } });
    }
}
