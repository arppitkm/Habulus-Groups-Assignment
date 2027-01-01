using System.ComponentModel.DataAnnotations;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Contracts;

public record AmenityDto(int Id, string Name);

public record OfferDto(int Id, int ListingId, string BuyerName, decimal OfferAmount, OfferStatus Status, DateTime CreatedAt);

public record ListingDetailsDto(
    int Id,
    string Title,
    string City,
    decimal AskingPrice,
    ListingStatus Status,
    DateTime CreatedAt,
    int Version,
    IReadOnlyList<AmenityDto> Amenities,
    IReadOnlyList<OfferDto> Offers);

public record CreateListingRequest(
    [Required(ErrorMessage = "Enter a title.")]
    [StringLength(FieldLimits.TitleLength, ErrorMessage = "The title can have at most {1} characters.")]
    [RegularExpression(FieldLimits.ReadableText, ErrorMessage = "The title needs at least one letter or number and no control characters.")]
    string Title,

    [Required(ErrorMessage = "Enter a city.")]
    [StringLength(FieldLimits.CityLength, ErrorMessage = "The city can have at most {1} characters.")]
    [RegularExpression(FieldLimits.ReadableText, ErrorMessage = "The city needs at least one letter or number and no control characters.")]
    string City,

    [Required(ErrorMessage = "Enter an asking price.")]
    [Range(FieldLimits.MinMoney, FieldLimits.MaxMoney, ErrorMessage = "The asking price must be between ₹1 and ₹1,000 crore.")]
    decimal? AskingPrice,

    IReadOnlyList<int>? AmenityIds);

/// <summary><c>Version</c> is the value the agent loaded. If it is no longer current, the edit is refused.</summary>
public record UpdateListingRequest(
    [Required(ErrorMessage = "Enter a title.")]
    [StringLength(FieldLimits.TitleLength, ErrorMessage = "The title can have at most {1} characters.")]
    [RegularExpression(FieldLimits.ReadableText, ErrorMessage = "The title needs at least one letter or number and no control characters.")]
    string Title,

    [Required(ErrorMessage = "Enter a city.")]
    [StringLength(FieldLimits.CityLength, ErrorMessage = "The city can have at most {1} characters.")]
    [RegularExpression(FieldLimits.ReadableText, ErrorMessage = "The city needs at least one letter or number and no control characters.")]
    string City,

    [Required(ErrorMessage = "Enter an asking price.")]
    [Range(FieldLimits.MinMoney, FieldLimits.MaxMoney, ErrorMessage = "The asking price must be between ₹1 and ₹1,000 crore.")]
    decimal? AskingPrice,

    IReadOnlyList<int>? AmenityIds,

    [Required(ErrorMessage = "Send the version of the listing you are editing.")]
    int? Version);
