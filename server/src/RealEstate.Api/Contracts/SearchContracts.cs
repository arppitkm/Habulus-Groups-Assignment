using System.ComponentModel.DataAnnotations;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Contracts;

public enum ListingSort
{
    Newest,
    PriceAsc,
    PriceDesc,
}

/// <summary>Query string of GET /api/listings. Every filter is optional and they combine with AND.</summary>
public class ListingSearchQuery
{
    /// <summary>Matches any part of the city name, ignoring case.</summary>
    [StringLength(FieldLimits.CityLength, ErrorMessage = "The city can have at most {1} characters.")]
    [RegularExpression(FieldLimits.NoControlCharacters, ErrorMessage = "The city contains characters that are not allowed.")]
    public string? City { get; set; }

    [Range(0, FieldLimits.MaxMoney, ErrorMessage = "The maximum price must be between ₹0 and ₹1,000 crore.")]
    public decimal? MaxPrice { get; set; }

    public ListingStatus? Status { get; set; }

    /// <summary>Repeat the parameter for several: ?amenityIds=1&amp;amenityIds=2. A listing must have all of them.</summary>
    [MaxLength(20, ErrorMessage = "Choose at most {1} amenities.")]
    public int[] AmenityIds { get; set; } = [];

    public ListingSort Sort { get; set; } = ListingSort.Newest;

    [Range(1, 100_000, ErrorMessage = "The page number must be between {1} and {2}.")]
    public int PageNumber { get; set; } = 1;

    [Range(1, 100, ErrorMessage = "The page size must be between {1} and {2}.")]
    public int PageSize { get; set; } = 9;
}

public record ListingSummaryDto(
    int Id,
    string Title,
    string City,
    decimal AskingPrice,
    ListingStatus Status,
    DateTime CreatedAt,
    int Version,
    int PendingOfferCount,
    IReadOnlyList<AmenityDto> Amenities);

public record PagedResult<T>(IReadOnlyList<T> Items, int PageNumber, int PageSize, int TotalCount)
{
    public int TotalPages => (int)Math.Ceiling(TotalCount / (double)PageSize);
}
