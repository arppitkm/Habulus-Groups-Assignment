using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using RealEstate.Api.Contracts;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Tests;

public class OfferTests(ApiFactory api)
{
    private async Task<ListingDetailsDto> CreateListingAsync(params string[] buyers)
    {
        var agent = await api.CreateClientAsync("Agent");
        var response = await agent.PostAsJsonAsync("/api/listings", new { title = "Lake House", city = "Chennai", askingPrice = 1_000_000 });
        var listing = await response.ReadAsync<ListingDetailsDto>();
        foreach (var buyer in buyers)
        {
            (await SubmitAsync(listing.Id, buyer)).EnsureSuccessStatusCode();
        }

        return await GetListingAsync(listing.Id);
    }

    private async Task<HttpResponseMessage> SubmitAsync(int listingId, string buyer, decimal amount = 950_000) =>
        await (await api.CreateClientAsync("Buyer", buyer)).PostAsJsonAsync($"/api/listings/{listingId}/offers", new { offerAmount = amount });

    private async Task<ListingDetailsDto> GetListingAsync(int id) =>
        await (await api.CreateClient().GetAsync($"/api/listings/{id}")).ReadAsync<ListingDetailsDto>();

    [Fact]
    public async Task Buyer_submits_an_offer_under_the_name_in_the_token()
    {
        var listing = await CreateListingAsync();
        var buyer = await api.CreateClientAsync("Buyer", "Aarav");

        var response = await buyer.PostAsJsonAsync($"/api/listings/{listing.Id}/offers", new { offerAmount = 950_000, buyerName = "Somebody Else" });
        var offer = await response.ReadAsync<OfferDto>();

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(("Aarav", 950_000m, OfferStatus.Pending), (offer.BuyerName, offer.OfferAmount, offer.Status));
        Assert.Equal(DateTime.UtcNow, offer.CreatedAt, TimeSpan.FromMinutes(1));
        Assert.Equal(offer, Assert.Single((await GetListingAsync(listing.Id)).Offers));
    }

    [Fact]
    public async Task Offer_endpoints_check_the_role()
    {
        var listing = await CreateListingAsync("Aarav");
        var (anonymous, buyer, agent) = (api.CreateClient(), await api.CreateClientAsync("Buyer"), await api.CreateClientAsync("Agent"));
        var offerId = listing.Offers[0].Id;

        await (await anonymous.PostAsJsonAsync($"/api/listings/{listing.Id}/offers", new { offerAmount = 1 })).ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        await (await agent.PostAsJsonAsync($"/api/listings/{listing.Id}/offers", new { offerAmount = 1 })).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        await (await buyer.PostAsync($"/api/offers/{offerId}/accept", null)).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        await (await buyer.PatchAsync($"/api/offers/{offerId}/reject", null)).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{ "offerAmount": 0 }""")]
    [InlineData("""{ "offerAmount": -1 }""")]
    [InlineData("""{ "offerAmount": 10000000001 }""")]
    [InlineData("""{ "offerAmount": "lots" }""")]
    public async Task Invalid_amounts_are_rejected(string body)
    {
        var buyer = await api.CreateClientAsync("Buyer");

        var response = await buyer.PostAsync("/api/listings/1/offers", new StringContent(body, System.Text.Encoding.UTF8, "application/json"));

        await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task A_buyer_has_at_most_one_pending_offer_per_listing()
    {
        var listing = await CreateListingAsync("Aarav");
        var agent = await api.CreateClientAsync("Agent");

        await (await SubmitAsync(listing.Id, "AARAV")).ShouldBeProblemAsync(HttpStatusCode.Conflict); // Same buyer, other casing.
        (await SubmitAsync(listing.Id, "Meera")).EnsureSuccessStatusCode();
        (await agent.PatchAsync($"/api/offers/{listing.Offers[0].Id}/reject", null)).EnsureSuccessStatusCode();
        (await SubmitAsync(listing.Id, "Aarav", 980_000)).EnsureSuccessStatusCode(); // Free to bid again after a rejection.
    }

    [Fact]
    public async Task Simultaneous_offers_from_one_buyer_create_only_one()
    {
        var listing = await CreateListingAsync();

        var responses = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => SubmitAsync(listing.Id, "Aarav")));

        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(7, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        Assert.Single((await GetListingAsync(listing.Id)).Offers);
    }

    /// <summary>Deliverable (b): accepting one offer sells the listing and rejects the competing offers.</summary>
    [Fact]
    public async Task Accepting_an_offer_sells_the_listing_and_rejects_the_other_pending_offers()
    {
        var listing = await CreateListingAsync("Aarav", "Meera", "Kabir");
        var other = await CreateListingAsync("Aarav");
        var agent = await api.CreateClientAsync("Agent");

        var response = await agent.PostAsync($"/api/offers/{listing.Offers[1].Id}/accept", null);
        var sold = await response.ReadAsync<ListingDetailsDto>();

        Assert.Equal((ListingStatus.Sold, listing.Version + 1), (sold.Status, sold.Version));
        Assert.Equal(
            [("Aarav", OfferStatus.Rejected), ("Meera", OfferStatus.Accepted), ("Kabir", OfferStatus.Rejected)],
            sold.Offers.Select(o => (o.BuyerName, o.Status)));
        Assert.Equal(OfferStatus.Pending, (await GetListingAsync(other.Id)).Offers[0].Status); // Other listings are untouched.
        await (await SubmitAsync(listing.Id, "Late Buyer")).ShouldBeProblemAsync(HttpStatusCode.Conflict);
    }

    /// <summary>
    /// Deliverable (c): two agents accept different offers on one listing at the same moment.
    /// The test holds a lock on the listing until both requests have read the same Version and are waiting
    /// to write, so the race happens on every run instead of depending on timing.
    /// </summary>
    [Fact]
    public async Task Two_agents_accepting_different_offers_at_once_gives_one_success_and_one_409()
    {
        var listing = await CreateListingAsync("Aarav", "Meera");
        var (agentA, agentB) = (await api.CreateClientAsync("Agent", "Agent A"), await api.CreateClientAsync("Agent", "Agent B"));

        var requests = await api.WithDbAsync(async db =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            await db.Database.ExecuteSqlAsync($"""SELECT 1 FROM "Listings" WHERE "Id" = {listing.Id} FOR UPDATE""");

            Task<HttpResponseMessage>[] running =
            [
                agentA.PostAsync($"/api/offers/{listing.Offers[0].Id}/accept", null),
                agentB.PostAsync($"/api/offers/{listing.Offers[1].Id}/accept", null),
            ];
            await WaitForBlockedWritesAsync(listing.Id, count: 2);

            await transaction.RollbackAsync(); // Releases both requests.
            return running;
        });
        var responses = await Task.WhenAll(requests);

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        var problem = await responses.Single(r => r.StatusCode != HttpStatusCode.OK).ShouldBeProblemAsync(HttpStatusCode.Conflict);
        Assert.Equal("Changed by someone else", problem.Title); // The lost-update conflict, not "already resolved".

        var final = await GetListingAsync(listing.Id);
        Assert.Equal(ListingStatus.Sold, final.Status);
        Assert.Single(final.Offers, o => o.Status == OfferStatus.Accepted);
        Assert.Single(final.Offers, o => o.Status == OfferStatus.Rejected);
    }

    private Task<bool> WaitForBlockedWritesAsync(int listingId, int count) => api.WithDbAsync(async db =>
    {
        for (var attempt = 0; attempt < 200; attempt++)
        {
            var blocked = await db.Database.SqlQuery<int>(
                $"""
                SELECT count(*)::int AS "Value" FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE 'UPDATE "Listings"%'
                """).SingleAsync();
            if (blocked == count)
            {
                return true;
            }

            await Task.Delay(25);
        }

        throw new TimeoutException($"Expected {count} blocked writes on listing {listingId}.");
    });

    [Fact]
    public async Task Offers_racing_with_an_accept_never_stay_pending_on_a_sold_listing()
    {
        var agent = await api.CreateClientAsync("Agent");

        for (var round = 0; round < 8; round++)
        {
            var listing = await CreateListingAsync("First");
            var submits = Enumerable.Range(0, 6).Select(i => SubmitAsync(listing.Id, $"Buyer {i}")).ToList();
            var accept = agent.PostAsync($"/api/offers/{listing.Offers[0].Id}/accept", null);

            (await accept).EnsureSuccessStatusCode();
            Assert.All(await Task.WhenAll(submits), r => Assert.Contains(r.StatusCode, new[] { HttpStatusCode.Created, HttpStatusCode.Conflict }));

            Assert.DoesNotContain((await GetListingAsync(listing.Id)).Offers, o => o.Status == OfferStatus.Pending);
        }
    }

    [Fact]
    public async Task Accept_and_reject_on_the_same_offer_cannot_both_win()
    {
        var agent = await api.CreateClientAsync("Agent");

        for (var round = 0; round < 8; round++)
        {
            var listing = await CreateListingAsync("Aarav");
            var offerId = listing.Offers[0].Id;

            var responses = await Task.WhenAll(
                agent.PostAsync($"/api/offers/{offerId}/accept", null),
                agent.PatchAsync($"/api/offers/{offerId}/reject", null));

            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict);
            var final = await GetListingAsync(listing.Id);
            Assert.Equal(final.Status == ListingStatus.Sold ? OfferStatus.Accepted : OfferStatus.Rejected, final.Offers[0].Status);
        }
    }

    [Fact]
    public async Task A_delete_racing_with_a_new_offer_never_loses_the_offer()
    {
        var agent = await api.CreateClientAsync("Agent");

        for (var round = 0; round < 8; round++)
        {
            var listing = await CreateListingAsync();

            var submit = SubmitAsync(listing.Id, "Aarav");
            var delete = agent.DeleteAsync($"/api/listings/{listing.Id}");
            var (submitted, deleted) = (await submit, await delete);

            // Either the offer was first and blocks the delete, or the delete was first and the offer gets a 404.
            Assert.Contains(
                (submitted.StatusCode, deleted.StatusCode),
                new[] { (HttpStatusCode.Created, HttpStatusCode.Conflict), (HttpStatusCode.NotFound, HttpStatusCode.NoContent) });
        }
    }

    [Fact]
    public async Task Resolved_and_missing_offers_cannot_be_changed()
    {
        var listing = await CreateListingAsync("Aarav");
        var agent = await api.CreateClientAsync("Agent");
        var url = $"/api/offers/{listing.Offers[0].Id}";

        var rejected = await (await agent.PatchAsync($"{url}/reject", null)).ReadAsync<OfferDto>();

        Assert.Equal(OfferStatus.Rejected, rejected.Status);
        await (await agent.PatchAsync($"{url}/reject", null)).ShouldBeProblemAsync(HttpStatusCode.Conflict);
        await (await agent.PostAsync($"{url}/accept", null)).ShouldBeProblemAsync(HttpStatusCode.Conflict);
        await (await agent.PostAsync("/api/offers/999999/accept", null)).ShouldBeProblemAsync(HttpStatusCode.NotFound);
        await (await agent.PatchAsync("/api/offers/999999/reject", null)).ShouldBeProblemAsync(HttpStatusCode.NotFound);
        await (await SubmitAsync(999_999, "Aarav")).ShouldBeProblemAsync(HttpStatusCode.NotFound);
        Assert.Equal(ListingStatus.Active, (await GetListingAsync(listing.Id)).Status);
    }
}
