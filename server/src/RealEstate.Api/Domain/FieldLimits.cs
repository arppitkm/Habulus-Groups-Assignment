namespace RealEstate.Api.Domain;

/// <summary>Limits shared by the database columns and the request validation.</summary>
public static class FieldLimits
{
    public const int TitleLength = 150;
    public const int CityLength = 80;
    public const int UserNameLength = 80;
    public const int StatusLength = 20;

    public const double MinMoney = 1;
    public const double MaxMoney = 1_000_000_000;

    /// <summary>PostgreSQL text cannot hold a NUL character, and no name or title needs control characters.</summary>
    public const string NoControlCharacters = @"\P{Cc}*";
}
