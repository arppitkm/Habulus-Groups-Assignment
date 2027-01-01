using System.Net;

namespace RealEstate.Api.Tests;

public class HealthTests(ApiFactory api)
{
    [Fact]
    public async Task Health_endpoint_reports_ok_when_the_database_is_reachable()
    {
        var response = await api.CreateClient().GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
