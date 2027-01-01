using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace RealEstate.Api.Errors;

public class ApiExceptionHandler(IProblemDetailsService problemDetails) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        var error = exception switch
        {
            ApiException known => known,

            // An UPDATE or DELETE matched zero rows because the concurrency token had changed.
            DbUpdateConcurrencyException => ApiException.Conflict(
                "Changed by someone else",
                "Someone else changed this while you were working on it. Load the latest version and try again."),

            _ => null,
        };

        if (error is null)
        {
            return false; // Unknown errors become a generic 500 without internal details.
        }

        context.Response.StatusCode = error.StatusCode;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            Exception = exception,
            ProblemDetails = new ProblemDetails
            {
                Status = error.StatusCode,
                Title = error.Title,
                Detail = error.Message,
                Instance = context.Request.Path,
            },
        });
    }
}
