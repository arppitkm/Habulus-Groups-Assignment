using System.Net;
using System.Net.Http.Json;
using RealEstate.Api.Contracts;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Tests;

public class ListingTests(ApiFactory api)
{
    private const int Pool = 1, Gym = 2, Parking = 3, EvCharger = 4, Balcony = 5;

    private static object Body(string title = "Harbour House", string city = "Boston", decimal price = 900_000, int[]? amenityIds = null, int? version = null) =>
        new { title, city, askingPrice = price, amenityIds = amenityIds ?? [], version };

    private static async Task<ListingDetailsDto> CreateAsync(HttpClient agent, int[]? amenityIds = null, string city = "Boston") =>
        await (await agent.PostAsJsonAsync("/api/listings", Body(city: city, amenityIds: amenityIds))).ReadAsync<ListingDetailsDto>();

    private Task<int> AddOfferAsync(int listingId, OfferStatus status) => api.WithDbAsync(async db =>
    {
        db.Offers.Add(new Offer { ListingId = listingId, BuyerName = "Alex", OfferAmount = 850_000, Status = status });
        return await db.SaveChangesAsync();
    });

    private Task<bool> MarkSoldAsync(int listingId) => api.WithDbAsync(async db =>
    {
        (await db.Listings.FindAsync(listingId))!.Status = ListingStatus.Sold;
        return await db.SaveChangesAsync() == 1;
    });

    [Fact]
    public async Task Agent_creates_an_active_listing_that_anyone_can_read()
    {
        var agent = await api.CreateClientAsync("Agent");

        var response = await agent.PostAsJsonAsync("/api/listings", Body("  Harbour House ", "Boston", 900_000.505m, [Gym, Pool, Gym]));
        var created = await response.ReadAsync<ListingDetailsDto>();

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var read = await (await api.CreateClient().GetAsync(response.Headers.Location)).ReadAsync<ListingDetailsDto>();
        Assert.Equal(created.Id, read.Id);
        Assert.Equal("Harbour House", read.Title);
        Assert.Equal(900_000.50m, read.AskingPrice);
        Assert.Equal(ListingStatus.Active, read.Status);
        Assert.Equal(1, read.Version);
        Assert.Equal(["Pool", "Gym"], read.Amenities.Select(a => a.Name));
        Assert.Empty(read.Offers);
    }

    [Fact]
    public async Task Writes_need_the_agent_role()
    {
        var anonymous = api.CreateClient();
        var buyer = await api.CreateClientAsync("Buyer");

        await (await anonymous.PostAsJsonAsync("/api/listings", Body())).ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        await (await buyer.PostAsJsonAsync("/api/listings", Body())).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        await (await buyer.PutAsJsonAsync("/api/listings/1", Body(version: 1))).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        await (await buyer.DeleteAsync("/api/listings/1")).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
    }

    [Theory]
    [InlineData("""{ "city": "Boston", "askingPrice": 1000 }""")]
    [InlineData("""{ "title": "  ", "city": "Boston", "askingPrice": 1000 }""")]
    [InlineData("""{ "title": "A", "city": "Boston" }""")]
    [InlineData("""{ "title": "A", "city": "Boston", "askingPrice": 0 }""")]
    [InlineData("""{ "title": "A", "city": "Boston", "askingPrice": -5 }""")]
    [InlineData("""{ "title": "A", "city": "Boston", "askingPrice": 99999999999999 }""")]
    [InlineData("""{ "title": "A\u0000B", "city": "Boston", "askingPrice": 1000 }""")]
    [InlineData("""{ "title": "A", "city": "Boston", "askingPrice": 1000, "amenityIds": [1, 999] }""")]
    public async Task Invalid_listings_are_rejected(string body)
    {
        var agent = await api.CreateClientAsync("Agent");

        var response = await agent.PostAsync("/api/listings", new StringContent(body, System.Text.Encoding.UTF8, "application/json"));

        await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Update_changes_the_fields_syncs_amenities_and_raises_the_version()
    {
        var agent = await api.CreateClientAsync("Agent");
        var listing = await CreateAsync(agent, [Pool, Gym]);

        var updated = await (await agent.PutAsJsonAsync($"/api/listings/{listing.Id}",
            Body("New title", "Denver", 750_000, [Gym, Parking], listing.Version))).ReadAsync<ListingDetailsDto>();

        Assert.Equal(("New title", "Denver", 750_000m, 2), (updated.Title, updated.City, updated.AskingPrice, updated.Version));
        Assert.Equal(["Gym", "Parking"], updated.Amenities.Select(a => a.Name));
        Assert.Equal(listing.CreatedAt, updated.CreatedAt);
    }

    [Fact]
    public async Task Editing_a_stale_copy_returns_409_even_when_only_amenities_changed()
    {
        var agent = await api.CreateClientAsync("Agent");
        var listing = await CreateAsync(agent, [Pool]);
        var url = $"/api/listings/{listing.Id}";

        (await agent.PutAsJsonAsync(url, Body(amenityIds: [Pool, Gym], version: 1))).EnsureSuccessStatusCode();
        var second = await agent.PutAsJsonAsync(url, Body(amenityIds: [Pool, Balcony], version: 1));

        await second.ShouldBeProblemAsync(HttpStatusCode.Conflict);
        var current = await (await agent.GetAsync(url)).ReadAsync<ListingDetailsDto>();
        Assert.Equal(["Pool", "Gym"], current.Amenities.Select(a => a.Name));
    }

    /// <summary>Deliverable (c): one of many simultaneous edits wins and every other one gets a 409.</summary>
    [Fact]
    public async Task Simultaneous_edits_let_one_agent_win_and_return_409_to_the_others()
    {
        var agent = await api.CreateClientAsync("Agent");

        for (var round = 0; round < 10; round++)
        {
            var listing = await CreateAsync(agent);

            // Everyone adds the same amenities, so the join table rows collide as well.
            var responses = await Task.WhenAll(Enumerable.Range(1, 6).Select(i => agent.PutAsJsonAsync(
                $"/api/listings/{listing.Id}",
                Body($"Edit {i}", amenityIds: [Pool, Gym, EvCharger], version: listing.Version))));

            Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.OK));
            foreach (var loser in responses.Where(r => r.StatusCode != HttpStatusCode.OK))
            {
                await loser.ShouldBeProblemAsync(HttpStatusCode.Conflict);
            }
        }
    }

    [Fact]
    public async Task Sold_listings_cannot_be_edited_or_deleted()
    {
        var agent = await api.CreateClientAsync("Agent");
        var listing = await CreateAsync(agent);
        await MarkSoldAsync(listing.Id);

        await (await agent.PutAsJsonAsync($"/api/listings/{listing.Id}", Body(version: 1))).ShouldBeProblemAsync(HttpStatusCode.BadRequest);
        await (await agent.DeleteAsync($"/api/listings/{listing.Id}")).ShouldBeProblemAsync(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task Delete_is_blocked_while_an_offer_is_pending_and_works_after_it_is_resolved()
    {
        var agent = await api.CreateClientAsync("Agent");
        var withPending = await CreateAsync(agent, [Pool]);
        var withRejected = await CreateAsync(agent, [Pool]);
        await AddOfferAsync(withPending.Id, OfferStatus.Pending);
        await AddOfferAsync(withRejected.Id, OfferStatus.Rejected);

        var problem = await (await agent.DeleteAsync($"/api/listings/{withPending.Id}")).ShouldBeProblemAsync(HttpStatusCode.Conflict);
        var deleted = await agent.DeleteAsync($"/api/listings/{withRejected.Id}");

        Assert.Contains("pending offer", problem.Detail);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        await (await agent.GetAsync($"/api/listings/{withRejected.Id}")).ShouldBeProblemAsync(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Missing_listings_return_404()
    {
        var agent = await api.CreateClientAsync("Agent");

        await (await agent.GetAsync("/api/listings/999999")).ShouldBeProblemAsync(HttpStatusCode.NotFound);
        await (await agent.PutAsJsonAsync("/api/listings/999999", Body(version: 1))).ShouldBeProblemAsync(HttpStatusCode.NotFound);
        await (await agent.DeleteAsync("/api/listings/999999")).ShouldBeProblemAsync(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task City_reuses_the_existing_spelling()
    {
        var agent = await api.CreateClientAsync("Agent");

        var listing = await CreateAsync(agent, city: " miami ");

        Assert.Equal("Miami", listing.City);
    }
}
