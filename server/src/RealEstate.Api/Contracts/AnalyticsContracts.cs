namespace RealEstate.Api.Contracts;

/// <summary><c>AverageOfferAmount</c> covers every offer in the city, whatever its status. It is null when there are none.</summary>
public record CitySummaryDto(string City, int ActiveListings, int SoldListings, decimal? AverageOfferAmount);
