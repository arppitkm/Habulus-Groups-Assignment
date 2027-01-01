using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using RealEstate.Api;
using RealEstate.Api.Auth;
using RealEstate.Api.Data;
using RealEstate.Api.Errors;
using RealEstate.Api.Services;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers().AddJsonOptions(options =>
    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false)));
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddApiDocs();
builder.Services.AddJwtAuth();
builder.Services.AddHealthChecks().AddDbContextCheck<AppDbContext>();

builder.Services.AddDbContext<AppDbContext>((services, options) => options.UseNpgsql(
    services.GetRequiredService<IConfiguration>().GetConnectionString("Default")
        ?? throw new InvalidOperationException("Set the ConnectionStrings:Default setting.")));

builder.Services.AddScoped<ListingService>();
builder.Services.AddScoped<OfferService>();

builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [])
    .AllowAnyHeader()
    .AllowAnyMethod()));

var app = builder.Build();

// Turn exceptions and bare status codes (401, 403, 404...) into RFC 7807 bodies.
app.UseExceptionHandler();
app.UseStatusCodePages();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health");

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

// Create or upgrade the schema and seed sample data before taking traffic.
await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    await DbSeeder.SeedAsync(db);
}

app.Run();

// Exposes the entry point to WebApplicationFactory in the test project.
public partial class Program;
