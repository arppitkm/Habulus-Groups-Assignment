using Microsoft.EntityFrameworkCore;
using RealEstate.Api.Data;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Tests;

/// <summary>Uses its own database so that other tests cannot change the counts.</summary>
public class SeedTests(SeedTests.FreshDatabase api) : IClassFixture<SeedTests.FreshDatabase>
{
    public sealed class FreshDatabase : ApiFactory;

    [Fact]
    public async Task Startup_seeds_the_required_sample_data_once()
    {
        // Seeding again must not add anything.
        await api.WithDbAsync(async db =>
        {
            await DbSeeder.SeedAsync(db);
            return true;
        });

        var (listings, amenities, offers) = await api.WithDbAsync(async db => (
            await db.Listings.Include(l => l.Offers).AsNoTracking().ToListAsync(),
            await db.Amenities.AsNoTracking().OrderBy(a => a.Id).Select(a => a.Name).ToListAsync(),
            await db.Offers.CountAsync()));

        Assert.Equal(15, listings.Count);
        Assert.Equal(3, listings.Select(l => l.City).Distinct().Count());
        Assert.Equal(["Pool", "Gym", "Parking", "EV Charger", "Balcony"], amenities);
        Assert.Equal(5, offers);
        Assert.All(listings, l => Assert.Equal(
            l.Status == ListingStatus.Sold ? 1 : 0,
            l.Offers.Count(o => o.Status == OfferStatus.Accepted)));
    }

    [Fact]
    public async Task New_rows_get_an_id_and_a_utc_timestamp_from_the_database()
    {
        var listing = new Listing { Title = "New home", City = "Boston", AskingPrice = 500_000 };

        await api.WithDbAsync(async db =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            db.Listings.Add(listing);
            return await db.SaveChangesAsync(); // Rolled back on dispose.
        });

        Assert.True(listing.Id > 15);
        Assert.Equal(DateTimeKind.Utc, listing.CreatedAt.Kind);
        Assert.Equal(DateTime.UtcNow, listing.CreatedAt, TimeSpan.FromMinutes(1));
    }
}
