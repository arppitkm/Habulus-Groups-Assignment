using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RealEstate.Api.Auth;
using RealEstate.Api.Contracts;
using RealEstate.Api.Data;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Controllers;

[ApiController]
[Route("api/analytics")]
[Authorize(Roles = Roles.Agent)]
public class AnalyticsController(AppDbContext db) : ControllerBase
{
    /// <summary>Active listings, sold listings and average offer per city, aggregated in SQL.</summary>
    [HttpGet("summary")]
    public Task<List<CitySummaryDto>> Summary(CancellationToken cancellationToken)
    {
        var listings = db.Listings
            .GroupBy(l => l.City)
            .Select(g => new
            {
                City = g.Key,
                Active = g.Count(l => l.Status == ListingStatus.Active),
                Sold = g.Count(l => l.Status == ListingStatus.Sold),
            });

        var offers = db.Offers
            .GroupBy(o => o.Listing!.City)
            .Select(g => new { City = g.Key, Average = g.Average(o => o.OfferAmount) });

        // Each side is grouped before the join. Joining the raw tables first would repeat a listing once
        // per offer and inflate the counts. The left join keeps cities that have no offers.
        return listings
            .LeftJoin(offers, l => l.City, o => o.City, (l, o) => new { l, Average = (decimal?)o!.Average })
            .OrderBy(x => x.l.City)
            .Select(x => new CitySummaryDto(x.l.City, x.l.Active, x.l.Sold, x.Average == null ? null : Math.Round(x.Average.Value, 2)))
            .ToListAsync(cancellationToken);
    }
}
