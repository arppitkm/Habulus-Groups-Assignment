using Microsoft.AspNetCore.Mvc;
using RealEstate.Api.Auth;
using RealEstate.Api.Contracts;

namespace RealEstate.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(TokenService tokens) : ControllerBase
{
    /// <summary>Returns a signed JWT for the given name and role. The spec asks for no passwords.</summary>
    [HttpPost("login")]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public LoginResponse Login(LoginRequest request)
    {
        var userName = request.UserName.Trim();
        var (token, expiresAt) = tokens.Create(userName, request.Role);

        return new LoginResponse(token, userName, request.Role, expiresAt);
    }
}
