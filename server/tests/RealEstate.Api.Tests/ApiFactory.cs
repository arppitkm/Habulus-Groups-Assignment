using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using RealEstate.Api.Data;

[assembly: AssemblyFixture(typeof(RealEstate.Api.Tests.ApiFactory))]

namespace RealEstate.Api.Tests;

/// <summary>
/// Runs the real API against its own throwaway PostgreSQL database, which is dropped at the end.
/// A real database is required: EF's in-memory provider ignores transactions, unique indexes and SQL.
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string _connectionString = new NpgsqlConnectionStringBuilder(
        Environment.GetEnvironmentVariable("TEST_DB_CONNECTION") ?? "Host=localhost;Port=5432")
    {
        Database = $"habulus_test_{Guid.NewGuid():N}",
    }.ConnectionString;

    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder
        .UseSetting("ConnectionStrings:Default", _connectionString)
        .UseSetting("Logging:LogLevel:Default", "Warning");

    public async ValueTask InitializeAsync()
    {
        // Starting the host runs the migrations and the seeder.
        await WithDbAsync(db => db.Database.CanConnectAsync());
    }

    public async Task<T> WithDbAsync<T>(Func<AppDbContext, Task<T>> action)
    {
        await using var scope = Services.CreateAsyncScope();
        return await action(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    public override async ValueTask DisposeAsync()
    {
        await WithDbAsync(db => db.Database.EnsureDeletedAsync());
        await base.DisposeAsync();
        GC.SuppressFinalize(this);
    }
}
