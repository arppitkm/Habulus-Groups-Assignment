namespace RealEstate.Api.Domain;

public enum OfferStatus
{
    Pending,
    Accepted,
    Rejected,
}

public class Offer
{
    public int Id { get; set; }

    public int ListingId { get; set; }

    public Listing? Listing { get; set; }

    public required string BuyerName { get; set; }

    public decimal OfferAmount { get; set; }

    public OfferStatus Status { get; set; } = OfferStatus.Pending;

    /// <summary>UTC. Set by the database on insert.</summary>
    public DateTime CreatedAt { get; set; }
}
