namespace RealEstate.Api.Domain;

public enum ListingStatus
{
    Active,
    Sold,
}

public class Listing
{
    public int Id { get; set; }

    public required string Title { get; set; }

    public required string City { get; set; }

    public decimal AskingPrice { get; set; }

    public ListingStatus Status { get; set; } = ListingStatus.Active;

    /// <summary>UTC. Set by the database on insert.</summary>
    public DateTime CreatedAt { get; set; }

    /// <summary>
    /// Optimistic locking token. Every write adds 1, and EF Core puts the value it read into the
    /// WHERE clause, so a write based on a stale copy matches zero rows and fails.
    /// </summary>
    public int Version { get; set; } = 1;

    public List<Amenity> Amenities { get; set; } = [];

    public List<Offer> Offers { get; set; } = [];
}
