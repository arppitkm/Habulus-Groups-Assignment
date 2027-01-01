using System.Net;
using RealEstate.Api.Contracts;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Tests;

public class SearchTests(ApiFactory api)
{
    private const int Pool = 1, Gym = 2, Parking = 3;

    /// <summary>Each test uses its own city name, so tests never see each other's rows.</summary>
    private async Task<string> AddListingsAsync(params (string Title, decimal Price, int[] AmenityIds)[] rows)
    {
        var city = $"City {Guid.NewGuid():N}";
        await api.WithDbAsync(async db =>
        {
            var amenities = db.Amenities.ToDictionary(a => a.Id);
            db.Listings.AddRange(rows.Select((row, i) => new Listing
            {
                Title = row.Title,
                City = city,
                AskingPrice = row.Price,
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddDays(i),
                Amenities = [.. row.AmenityIds.Select(id => amenities[id])],
            }));
            return await db.SaveChangesAsync();
        });
        return city;
    }

    private async Task<PagedResult<ListingSummaryDto>> SearchAsync(string city, string more = "") =>
        await (await api.CreateClient().GetAsync($"/api/listings?city={Uri.EscapeDataString(city)}{more}"))
            .ReadAsync<PagedResult<ListingSummaryDto>>();

    private static IEnumerable<string> Titles(PagedResult<ListingSummaryDto> page) => page.Items.Select(l => l.Title);

    /// <summary>Deliverable (a): selecting several amenities returns only listings that have all of them.</summary>
    [Fact]
    public async Task Amenity_filter_returns_only_listings_that_have_every_selected_amenity()
    {
        var city = await AddListingsAsync(
            ("Pool only", 100, [Pool]),
            ("Gym only", 100, [Gym]),
            ("Pool and gym", 100, [Pool, Gym]),
            ("All three", 100, [Pool, Gym, Parking]),
            ("Nothing", 100, []));

        var one = await SearchAsync(city, $"&amenityIds={Pool}");
        var two = await SearchAsync(city, $"&amenityIds={Pool}&amenityIds={Gym}");
        var three = await SearchAsync(city, $"&amenityIds={Pool}&amenityIds={Gym}&amenityIds={Parking}");
        var repeated = await SearchAsync(city, $"&amenityIds={Pool}&amenityIds={Pool}");
        var unknown = await SearchAsync(city, $"&amenityIds={Pool}&amenityIds=999");

        Assert.Equal(["All three", "Pool and gym", "Pool only"], Titles(one));
        Assert.Equal(["All three", "Pool and gym"], Titles(two));
        Assert.Equal(2, two.TotalCount);
        Assert.Equal(["Pool", "Gym", "Parking"], two.Items[0].Amenities.Select(a => a.Name)); // All amenities, not only the filtered ones.
        Assert.Equal(["All three"], Titles(three));
        Assert.Equal(3, repeated.TotalCount);
        Assert.Empty(unknown.Items);
    }

    [Fact]
    public async Task Filters_combine_and_the_price_limit_is_inclusive()
    {
        var city = await AddListingsAsync(("Cheap", 100, [Pool]), ("Exact", 200, [Pool]), ("Too expensive", 200.01m, [Pool]), ("No pool", 50, []));

        var page = await SearchAsync(city.ToUpperInvariant(), $"&maxPrice=200&status=active&amenityIds={Pool}&sort=priceAsc");

        Assert.Equal(["Cheap", "Exact"], Titles(page));
        Assert.Empty((await SearchAsync(city, "&status=Sold")).Items);
    }

    [Theory]
    [InlineData("newest", new[] { "C", "B", "A" })]
    [InlineData("priceAsc", new[] { "B", "C", "A" })]
    [InlineData("priceDesc", new[] { "A", "C", "B" })]
    public async Task Results_can_be_sorted(string sort, string[] expected)
    {
        var city = await AddListingsAsync(("A", 300, []), ("B", 100, []), ("C", 200, []));

        Assert.Equal(expected, Titles(await SearchAsync(city, $"&sort={sort}")));
    }

    [Fact]
    public async Task Pages_never_repeat_or_skip_rows_even_when_prices_are_equal()
    {
        var city = await AddListingsAsync([.. Enumerable.Range(1, 7).Select(i => ($"Home {i}", 500m, Array.Empty<int>()))]);

        var pages = new List<PagedResult<ListingSummaryDto>>();
        for (var number = 1; number <= 4; number++)
        {
            pages.Add(await SearchAsync(city, $"&sort=priceAsc&pageSize=3&pageNumber={number}"));
        }

        Assert.Equal([3, 3, 1, 0], pages.Select(p => p.Items.Count));
        Assert.All(pages, p => Assert.Equal((7, 3), (p.TotalCount, p.TotalPages)));
        Assert.Equal(7, pages.SelectMany(p => p.Items).Select(l => l.Id).Distinct().Count());
    }

    [Fact]
    public async Task Wildcards_in_the_city_are_treated_as_plain_text()
    {
        await AddListingsAsync(("A", 100, []));

        Assert.Equal(0, (await SearchAsync("%")).TotalCount);
        Assert.Equal(0, (await SearchAsync("_")).TotalCount);
        Assert.Equal(0, (await SearchAsync(@"\")).TotalCount);
    }

    [Theory]
    [InlineData("pageNumber=0")]
    [InlineData("pageNumber=2147483647")]
    [InlineData("pageSize=0")]
    [InlineData("pageSize=101")]
    [InlineData("maxPrice=-1")]
    [InlineData("maxPrice=abc")]
    [InlineData("status=Unknown")]
    [InlineData("status=7")]
    [InlineData("sort=random")]
    [InlineData("amenityIds=abc")]
    [InlineData("city=a%00b")]
    public async Task Invalid_parameters_return_400(string query)
    {
        var response = await api.CreateClient().GetAsync($"/api/listings?{query}");

        await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Amenities_are_public_and_ordered()
    {
        var amenities = await (await api.CreateClient().GetAsync("/api/amenities")).ReadAsync<List<AmenityDto>>();

        Assert.Equal(["Pool", "Gym", "Parking", "EV Charger", "Balcony"], amenities.Select(a => a.Name));
    }
}
