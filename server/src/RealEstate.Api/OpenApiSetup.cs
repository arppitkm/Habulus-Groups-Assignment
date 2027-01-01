using Microsoft.OpenApi;

namespace RealEstate.Api;

public static class OpenApiSetup
{
    /// <summary>Adds the JWT scheme to the OpenAPI document so the API reference can send a token.</summary>
    public static IServiceCollection AddApiDocs(this IServiceCollection services) =>
        services.AddOpenApi(options => options.AddDocumentTransformer((document, _, _) =>
        {
            document.Info.Title = "Real Estate Listing & Offer API";
            document.Info.Description = "All amounts are in Indian Rupees (INR). All times are in UTC.";
            document.Components ??= new OpenApiComponents();
            document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
            document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
            {
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                BearerFormat = "JWT",
                Description = "Token from POST /api/auth/login",
            };
            return Task.CompletedTask;
        }));
}
