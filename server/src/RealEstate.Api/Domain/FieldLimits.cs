namespace RealEstate.Api.Domain;

/// <summary>Limits shared by the database columns and the request validation.</summary>
public static class FieldLimits
{
    public const int TitleLength = 150;
    public const int CityLength = 80;
    public const int UserNameLength = 80;
    public const int StatusLength = 20;

    /// <summary>All amounts are in Indian Rupees.</summary>
    public const double MinMoney = 1;

    /// <summary>1,000 crore.</summary>
    public const double MaxMoney = 10_000_000_000;

    /// <summary>PostgreSQL text cannot hold a NUL character, and no name or title needs control characters.</summary>
    public const string NoControlCharacters = @"\P{Cc}*";

    /// <summary>Also needs a letter or digit, so text that only contains invisible characters is refused.</summary>
    public const string ReadableText = @"^\P{Cc}*[\p{L}\p{N}]\P{Cc}*$";
}
