using System.Net;
using RealEstate.Api.Contracts;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Tests;

public class AnalyticsTests(ApiFactory api)
{
    private static Listing Home(string city, ListingStatus status, params (string Buyer, decimal Amount, OfferStatus Status)[] offers) => new()
    {
        Title = "Home",
        City = city,
        AskingPrice = 100,
        Status = status,
        Offers = [.. offers.Select(o => new Offer { BuyerName = o.Buyer, OfferAmount = o.Amount, Status = o.Status })],
    };

    [Fact]
    public async Task Summary_counts_each_listing_once_and_averages_all_offers_in_the_city()
    {
        string busy = $"Busy {Guid.NewGuid():N}", quiet = $"Quiet {Guid.NewGuid():N}";
        await api.WithDbAsync(async db =>
        {
            db.Listings.AddRange(
                Home(busy, ListingStatus.Active, ("A", 100, OfferStatus.Pending), ("B", 200, OfferStatus.Pending), ("C", 100, OfferStatus.Rejected)),
                Home(busy, ListingStatus.Active),
                Home(busy, ListingStatus.Sold, ("A", 300, OfferStatus.Accepted), ("B", 300, OfferStatus.Rejected), ("C", 301, OfferStatus.Rejected)),
                Home(quiet, ListingStatus.Active));
            return await db.SaveChangesAsync();
        });
        var agent = await api.CreateClientAsync("Agent");

        var summary = await (await agent.GetAsync("/api/analytics/summary")).ReadAsync<List<CitySummaryDto>>();

        Assert.Equal(new CitySummaryDto(busy, 2, 1, 216.83m), summary.Single(s => s.City == busy)); // 1301 / 6
        Assert.Equal(new CitySummaryDto(quiet, 1, 0, null), summary.Single(s => s.City == quiet));
    }

    [Fact]
    public async Task Summary_is_for_agents_only()
    {
        var buyer = await api.CreateClientAsync("Buyer");

        await (await api.CreateClient().GetAsync("/api/analytics/summary")).ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        await (await buyer.GetAsync("/api/analytics/summary")).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
    }
}
