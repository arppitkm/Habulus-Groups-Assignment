using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RealEstate.Api.Contracts;
using RealEstate.Api.Data;

namespace RealEstate.Api.Controllers;

[ApiController]
[Route("api/amenities")]
public class AmenitiesController(AppDbContext db) : ControllerBase
{
    /// <summary>Lists all amenities. The search filters and the listing form need the ids.</summary>
    [HttpGet]
    public Task<List<AmenityDto>> GetAll(CancellationToken cancellationToken) =>
        db.Amenities.OrderBy(a => a.Id).Select(a => new AmenityDto(a.Id, a.Name)).ToListAsync(cancellationToken);
}
