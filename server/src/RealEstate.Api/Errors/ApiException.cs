namespace RealEstate.Api.Errors;

/// <summary>
/// A rule the request broke. Services throw it and <see cref="ApiExceptionHandler"/> turns it into
/// an RFC 7807 response, so controllers contain no error handling. The message is shown to users.
/// </summary>
public class ApiException(int statusCode, string title, string detail) : Exception(detail)
{
    public int StatusCode { get; } = statusCode;

    public string Title { get; } = title;

    public static ApiException BadRequest(string title, string detail) =>
        new(StatusCodes.Status400BadRequest, title, detail);

    public static ApiException NotFound(string what) =>
        new(StatusCodes.Status404NotFound, $"{what} not found", $"This {what.ToLowerInvariant()} does not exist or was deleted.");

    public static ApiException Conflict(string title, string detail) =>
        new(StatusCodes.Status409Conflict, title, detail);
}
