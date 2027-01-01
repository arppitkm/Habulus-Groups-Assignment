using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RealEstate.Api.Auth;
using RealEstate.Api.Contracts;
using RealEstate.Api.Services;

namespace RealEstate.Api.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class OffersController(OfferService offers, ListingService listings) : ControllerBase
{
    /// <summary>Submits an offer as the logged-in buyer. 409 when the listing is sold or the buyer already has a pending offer.</summary>
    [HttpPost("listings/{id:int}/offers")]
    [Authorize(Roles = Roles.Buyer)]
    [ProducesResponseType<OfferDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<OfferDto>> Submit(int id, SubmitOfferRequest request, CancellationToken cancellationToken)
    {
        var offer = await offers.SubmitAsync(id, User.Identity!.Name!, request, cancellationToken);
        return CreatedAtAction(nameof(ListingsController.Get), "Listings", new { id }, offer);
    }

    /// <summary>Rejects a pending offer.</summary>
    [HttpPatch("offers/{id:int}/reject")]
    [Authorize(Roles = Roles.Agent)]
    [ProducesResponseType<OfferDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<OfferDto> Reject(int id, CancellationToken cancellationToken) => offers.RejectAsync(id, cancellationToken);

    /// <summary>Accepts a pending offer, marks the listing Sold and rejects its other pending offers. Returns the listing.</summary>
    [HttpPost("offers/{id:int}/accept")]
    [Authorize(Roles = Roles.Agent)]
    [ProducesResponseType<ListingDetailsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ListingDetailsDto> Accept(int id, CancellationToken cancellationToken)
    {
        var listingId = await offers.AcceptAsync(id, cancellationToken);
        return await listings.GetAsync(listingId, cancellationToken);
    }
}
