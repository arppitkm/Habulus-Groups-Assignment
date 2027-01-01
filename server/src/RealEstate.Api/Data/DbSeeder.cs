using Microsoft.EntityFrameworkCore;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Data;

/// <summary>
/// Fills an empty database with 5 amenities, 15 listings in 3 cities and 5 offers.
/// This runs as code instead of EF's HasData because HasData inserts fixed ids without moving the
/// PostgreSQL identity sequence, so the first listing created through the API would hit a duplicate key.
/// </summary>
public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext db, CancellationToken cancellationToken = default)
    {
        // The API never deletes amenities, so they mark a database that was already seeded.
        // Checking listings instead would bring the samples back after an agent removes them all.
        if (await db.Amenities.AnyAsync(cancellationToken))
        {
            return;
        }

        var pool = new Amenity { Name = "Pool" };
        var gym = new Amenity { Name = "Gym" };
        var parking = new Amenity { Name = "Parking" };
        var evCharger = new Amenity { Name = "EV Charger" };
        var balcony = new Amenity { Name = "Balcony" };

        // Inserted first and in this order so the ids are always 1 to 5.
        foreach (var amenity in new[] { pool, gym, parking, evCharger, balcony })
        {
            db.Amenities.Add(amenity);
            await db.SaveChangesAsync(cancellationToken);
        }

        var now = DateTime.UtcNow;

        Listing Create(string title, string city, decimal price, int daysAgo, params Amenity[] amenities) => new()
        {
            Title = title,
            City = city,
            AskingPrice = price,
            CreatedAt = now.AddDays(-daysAgo),
            Amenities = [.. amenities],
        };

        var penthouse = Create("Skyline Penthouse on Fifth", "New York", 8_950_000, 2, pool, gym, parking, evCharger, balcony);
        var loft = Create("Tribeca Cast-Iron Loft", "New York", 4_275_000, 9, gym, parking);
        var villa = Create("Star Island Waterfront Villa", "Miami", 12_400_000, 4, pool, gym, parking, evCharger, balcony);
        var artDeco = Create("Art Deco Residence, South Beach", "Miami", 1_680_000, 31, pool, balcony);

        List<Listing> listings =
        [
            penthouse,
            loft,
            Create("Central Park West Classic Six", "New York", 6_120_000, 14, gym, balcony),
            Create("Brooklyn Heights Garden Townhouse", "New York", 5_490_000, 21, parking, evCharger),
            Create("Hudson Yards Glass Residence", "New York", 3_350_000, 6, pool, gym, balcony),
            villa,
            artDeco,
            Create("Brickell Bay Sky Residence", "Miami", 2_950_000, 11, pool, gym, parking, balcony),
            Create("Coconut Grove Courtyard Home", "Miami", 3_780_000, 18, pool, parking, evCharger),
            Create("Edgewater Studio with Bay Views", "Miami", 795_000, 1, gym, balcony),
            Create("Hollywood Hills Glass House", "Los Angeles", 7_650_000, 3, pool, parking, evCharger, balcony),
            Create("Venice Canals Modern Retreat", "Los Angeles", 4_890_000, 16, parking, balcony),
            Create("Beverly Hills Mediterranean Estate", "Los Angeles", 14_900_000, 7, pool, gym, parking, evCharger),
            Create("Silver Lake Mid-Century Home", "Los Angeles", 2_240_000, 25, parking),
            Create("Arts District Designer Loft", "Los Angeles", 1_395_000, 12, gym, parking, evCharger),
        ];

        Offer Bid(string buyer, decimal amount, OfferStatus status, int daysAgo) => new()
        {
            BuyerName = buyer,
            OfferAmount = amount,
            Status = status,
            CreatedAt = now.AddDays(-daysAgo),
        };

        // Two open bids competing for the same home.
        penthouse.Offers.Add(Bid("Olivia Bennett", 8_600_000, OfferStatus.Pending, 1));
        penthouse.Offers.Add(Bid("James Carter", 8_800_000, OfferStatus.Pending, 0));

        // Two completed sales. A Sold listing always has exactly one Accepted offer.
        loft.Status = ListingStatus.Sold;
        loft.Offers.Add(Bid("Sophia Nguyen", 4_050_000, OfferStatus.Rejected, 7));
        loft.Offers.Add(Bid("Daniel Rossi", 4_200_000, OfferStatus.Accepted, 5));

        artDeco.Status = ListingStatus.Sold;
        artDeco.Offers.Add(Bid("Amara Lewis", 1_650_000, OfferStatus.Accepted, 20));

        db.Listings.AddRange(listings);
        await db.SaveChangesAsync(cancellationToken);
    }
}
