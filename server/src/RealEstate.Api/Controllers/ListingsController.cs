using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RealEstate.Api.Auth;
using RealEstate.Api.Contracts;
using RealEstate.Api.Services;

namespace RealEstate.Api.Controllers;

/// <summary>Agent-only by default. Public endpoints opt out with [AllowAnonymous].</summary>
[ApiController]
[Route("api/listings")]
[Authorize(Roles = Roles.Agent)]
public class ListingsController(ListingService listings) : ControllerBase
{
    /// <summary>Returns a listing with its amenities and its offers, oldest offer first.</summary>
    [HttpGet("{id:int}")]
    [AllowAnonymous]
    [ProducesResponseType<ListingDetailsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<ListingDetailsDto> Get(int id, CancellationToken cancellationToken) =>
        listings.GetAsync(id, cancellationToken);

    /// <summary>Creates an Active listing.</summary>
    [HttpPost]
    [ProducesResponseType<ListingDetailsDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<ListingDetailsDto>> Create(CreateListingRequest request, CancellationToken cancellationToken)
    {
        var listing = await listings.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = listing.Id }, listing);
    }

    /// <summary>Updates a listing and its amenities. 400 when it is sold, 409 when the version is out of date.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType<ListingDetailsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<ListingDetailsDto> Update(int id, UpdateListingRequest request, CancellationToken cancellationToken) =>
        listings.UpdateAsync(id, request, cancellationToken);

    /// <summary>Deletes a listing. 409 when it is sold or still has pending offers.</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await listings.DeleteAsync(id, cancellationToken);
        return NoContent();
    }
}
