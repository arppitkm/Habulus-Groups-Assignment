using System.Net;
using System.Net.Http.Json;
using Microsoft.IdentityModel.JsonWebTokens;
using RealEstate.Api.Contracts;

namespace RealEstate.Api.Tests;

public class AuthTests(ApiFactory api)
{
    [Theory]
    [InlineData("Buyer")]
    [InlineData("Agent")]
    public async Task Login_returns_a_signed_token_with_the_name_and_role(string role)
    {
        var response = await api.CreateClient().PostAsJsonAsync("/api/auth/login", new { userName = "  Aarav ", role });

        var login = await response.ReadAsync<LoginResponse>();
        var token = new JsonWebToken(login.Token);
        Assert.Equal("Aarav", login.UserName);
        Assert.Equal("Aarav", token.GetClaim("name").Value);
        Assert.Equal(role, token.GetClaim("role").Value);
        Assert.Equal("HS256", token.Alg);
        Assert.InRange(login.ExpiresAt, DateTime.UtcNow.AddHours(7), DateTime.UtcNow.AddHours(9));
    }

    [Theory]
    [InlineData("""{ "userName": "Aarav", "role": "Admin" }""")]
    [InlineData("""{ "userName": "Aarav" }""")]
    [InlineData("""{ "userName": "   ", "role": "Buyer" }""")]
    [InlineData("""{ "role": "Buyer" }""")]
    [InlineData("""{ "userName": "\u200B\u2060", "role": "Buyer" }""")] // Invisible characters only.
    [InlineData("not json")]
    [InlineData("")]
    public async Task Login_rejects_bad_input_with_problem_details(string body)
    {
        var content = new StringContent(body, System.Text.Encoding.UTF8, "application/json");

        var response = await api.CreateClient().PostAsync("/api/auth/login", content);

        await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Unknown_routes_return_problem_details()
    {
        var response = await api.CreateClient().GetAsync("/api/nothing-here");

        await response.ShouldBeProblemAsync(HttpStatusCode.NotFound);
    }
}
