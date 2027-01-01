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

        // Prices are in Indian Rupees. 1 crore = 1,00,00,000.
        var penthouse = Create("Worli Sea-Face Sky Penthouse", "Mumbai", 42_00_00_000, 2, pool, gym, parking, evCharger, balcony);
        var loft = Create("Hauz Khas Village Loft", "New Delhi", 6_25_00_000, 9, gym, parking);
        var artDeco = Create("Colaba Art Deco Residence", "Mumbai", 12_50_00_000, 31, pool, balcony);

        List<Listing> listings =
        [
            penthouse,
            artDeco,
            Create("Bandra Bandstand Villa", "Mumbai", 65_00_00_000, 4, pool, gym, parking, evCharger, balcony),
            Create("Juhu Beach Courtyard Home", "Mumbai", 28_00_00_000, 18, pool, parking, evCharger),
            Create("Lower Parel Designer Loft", "Mumbai", 8_90_00_000, 12, gym, parking, evCharger),
            Create("Powai Lakeview Residence", "Mumbai", 4_75_00_000, 1, gym, balcony),
            loft,
            Create("Golf Links Heritage Villa", "New Delhi", 58_00_00_000, 7, pool, gym, parking, evCharger),
            Create("Jor Bagh Garden Townhouse", "New Delhi", 32_00_00_000, 21, parking, evCharger),
            Create("Vasant Vihar Park Residence", "New Delhi", 18_50_00_000, 14, gym, balcony),
            Create("Chanakyapuri Glass House", "New Delhi", 24_00_00_000, 3, pool, parking, evCharger, balcony),
            Create("Sadashivanagar Palm Estate", "Bengaluru", 36_00_00_000, 6, pool, gym, parking, balcony),
            Create("Indiranagar Modern Home", "Bengaluru", 7_80_00_000, 16, parking, balcony),
            Create("Koramangala Warehouse Loft", "Bengaluru", 5_60_00_000, 25, parking),
            Create("Whitefield Sky Residence", "Bengaluru", 2_95_00_000, 11, pool, gym, parking, balcony),
        ];

        Offer Bid(string buyer, decimal amount, OfferStatus status, int daysAgo) => new()
        {
            BuyerName = buyer,
            OfferAmount = amount,
            Status = status,
            CreatedAt = now.AddDays(-daysAgo),
        };

        // Two open bids competing for the same home.
        penthouse.Offers.Add(Bid("Ananya Iyer", 40_50_00_000, OfferStatus.Pending, 1));
        penthouse.Offers.Add(Bid("Rohan Mehta", 41_25_00_000, OfferStatus.Pending, 0));

        // Two completed sales. A Sold listing always has exactly one Accepted offer.
        loft.Status = ListingStatus.Sold;
        loft.Offers.Add(Bid("Kavya Nair", 5_90_00_000, OfferStatus.Rejected, 7));
        loft.Offers.Add(Bid("Arjun Malhotra", 6_10_00_000, OfferStatus.Accepted, 5));

        artDeco.Status = ListingStatus.Sold;
        artDeco.Offers.Add(Bid("Sneha Kulkarni", 12_25_00_000, OfferStatus.Accepted, 20));

        db.Listings.AddRange(listings);
        await db.SaveChangesAsync(cancellationToken);
    }
}
