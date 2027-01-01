using Microsoft.EntityFrameworkCore;
using RealEstate.Api.Contracts;
using RealEstate.Api.Data;
using RealEstate.Api.Domain;
using RealEstate.Api.Errors;

namespace RealEstate.Api.Services;

public class ListingService(AppDbContext db)
{
    /// <summary>Filters, sorts, counts and pages in SQL. Only the requested page reaches the application.</summary>
    public async Task<PagedResult<ListingSummaryDto>> SearchAsync(ListingSearchQuery search, CancellationToken cancellationToken)
    {
        var query = db.Listings.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search.City))
        {
            query = query.Where(l => EF.Functions.ILike(l.City, $"%{EscapeLike(search.City.Trim())}%", "\\"));
        }

        if (search.MaxPrice is { } maxPrice)
        {
            query = query.Where(l => l.AskingPrice <= maxPrice);
        }

        if (search.Status is { } status)
        {
            query = query.Where(l => l.Status == status);
        }

        // "Has ALL selected amenities": one EXISTS per amenity, combined with AND. A single
        // ids.Contains(a.Id) would mean "has ANY of them".
        foreach (var amenityId in search.AmenityIds.Distinct())
        {
            query = query.Where(l => l.Amenities.Any(a => a.Id == amenityId));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        // Id breaks ties. Without it, rows with equal prices could repeat or go missing between pages.
        var sorted = search.Sort switch
        {
            ListingSort.PriceAsc => query.OrderBy(l => l.AskingPrice).ThenBy(l => l.Id),
            ListingSort.PriceDesc => query.OrderByDescending(l => l.AskingPrice).ThenBy(l => l.Id),
            _ => query.OrderByDescending(l => l.CreatedAt).ThenByDescending(l => l.Id),
        };

        var items = await sorted
            .Skip((search.PageNumber - 1) * search.PageSize)
            .Take(search.PageSize)
            .Select(l => new ListingSummaryDto(
                l.Id,
                l.Title,
                l.City,
                l.AskingPrice,
                l.Status,
                l.CreatedAt,
                l.Version,
                l.Offers.Count(o => o.Status == OfferStatus.Pending),
                l.Amenities.OrderBy(a => a.Id).Select(a => new AmenityDto(a.Id, a.Name)).ToList()))
            .ToListAsync(cancellationToken);

        return new PagedResult<ListingSummaryDto>(items, search.PageNumber, search.PageSize, totalCount);
    }

    public async Task<ListingDetailsDto> GetAsync(int id, CancellationToken cancellationToken)
    {
        // Split query: joining amenities and offers in one statement would return amenities x offers rows.
        return await db.Listings
            .AsNoTracking()
            .AsSplitQuery()
            .Where(l => l.Id == id)
            .Select(l => new ListingDetailsDto(
                l.Id,
                l.Title,
                l.City,
                l.AskingPrice,
                l.Status,
                l.CreatedAt,
                l.Version,
                l.Amenities.OrderBy(a => a.Id).Select(a => new AmenityDto(a.Id, a.Name)).ToList(),
                l.Offers
                    .OrderBy(o => o.CreatedAt).ThenBy(o => o.Id)
                    .Select(o => new OfferDto(o.Id, o.ListingId, o.BuyerName, o.OfferAmount, o.Status, o.CreatedAt))
                    .ToList()))
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw ApiException.NotFound("Listing");
    }

    public async Task<ListingDetailsDto> CreateAsync(CreateListingRequest request, CancellationToken cancellationToken)
    {
        var listing = new Listing
        {
            Title = request.Title.Trim(),
            City = await ResolveCityAsync(request.City, cancellationToken),
            AskingPrice = Math.Round(request.AskingPrice!.Value, 2),
            Amenities = await LoadAmenitiesAsync(request.AmenityIds, cancellationToken),
        };

        db.Listings.Add(listing);
        await db.SaveChangesAsync(cancellationToken);

        return await GetAsync(listing.Id, cancellationToken);
    }

    public async Task<ListingDetailsDto> UpdateAsync(int id, UpdateListingRequest request, CancellationToken cancellationToken)
    {
        var listing = await db.Listings.Include(l => l.Amenities).FirstOrDefaultAsync(l => l.Id == id, cancellationToken)
            ?? throw ApiException.NotFound("Listing");

        if (listing.Status == ListingStatus.Sold)
        {
            throw ApiException.BadRequest("Listing is sold", "A sold listing can no longer be edited.");
        }

        var amenities = await LoadAmenitiesAsync(request.AmenityIds, cancellationToken);

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        // Step 1: claim the version. This runs UPDATE ... WHERE "Version" = <the version the agent loaded>.
        // A stale or simultaneous edit matches zero rows, which EF Core reports as a concurrency conflict (409).
        // It must come before the amenities: in a single SaveChanges EF Core inserts the join rows first, and two
        // agents adding the same amenity would hit a duplicate key (500) before the version is ever checked.
        db.Entry(listing).Property(l => l.Version).OriginalValue = request.Version!.Value;
        listing.Version = request.Version.Value + 1;
        listing.Title = request.Title.Trim();
        listing.City = await ResolveCityAsync(request.City, cancellationToken);
        listing.AskingPrice = Math.Round(request.AskingPrice!.Value, 2);
        await db.SaveChangesAsync(cancellationToken);

        // Step 2: EF Core compares the two lists and only inserts or deletes the difference.
        listing.Amenities.Clear();
        listing.Amenities.AddRange(amenities);
        await db.SaveChangesAsync(cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        return await GetAsync(id, cancellationToken);
    }

    public async Task DeleteAsync(int id, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        // Lock the row first. Without it, an offer could arrive between the check and the delete,
        // and the cascade would silently remove a buyer's new bid.
        var listing = (await db.Listings
            .FromSql($"""SELECT * FROM "Listings" WHERE "Id" = {id} FOR UPDATE""")
            .ToListAsync(cancellationToken))
            .SingleOrDefault()
            ?? throw ApiException.NotFound("Listing");

        if (listing.Status == ListingStatus.Sold)
        {
            throw ApiException.Conflict("Listing is sold", "A sold listing can't be deleted.");
        }

        var pendingOffers = await db.Offers.CountAsync(
            o => o.ListingId == id && o.Status == OfferStatus.Pending, cancellationToken);

        if (pendingOffers > 0)
        {
            throw ApiException.Conflict(
                "Listing has pending offers",
                $"Accept or reject the {(pendingOffers == 1 ? "pending offer" : $"{pendingOffers} pending offers")} before you delete this listing.");
        }

        db.Listings.Remove(listing);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    private async Task<List<Amenity>> LoadAmenitiesAsync(IReadOnlyList<int>? ids, CancellationToken cancellationToken)
    {
        var wanted = (ids ?? []).Distinct().ToList();
        var found = await db.Amenities.Where(a => wanted.Contains(a.Id)).ToListAsync(cancellationToken);
        var unknown = wanted.Except(found.Select(a => a.Id)).ToList();

        return unknown.Count == 0
            ? found
            : throw ApiException.BadRequest("Unknown amenity", $"These amenity ids do not exist: {string.Join(", ", unknown)}.");
    }

    /// <summary>Reuses the spelling already in the database, so "mumbai" does not become a second city in the summary.</summary>
    private async Task<string> ResolveCityAsync(string city, CancellationToken cancellationToken)
    {
        var name = city.Trim();
        return await db.Listings
            .Where(l => l.City.ToLower() == name.ToLower())
            .OrderBy(l => l.Id)
            .Select(l => l.City)
            .FirstOrDefaultAsync(cancellationToken) ?? name;
    }

    /// <summary>Makes % and _ in the user's text match literally instead of acting as wildcards.</summary>
    private static string EscapeLike(string text) =>
        text.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_");
}
