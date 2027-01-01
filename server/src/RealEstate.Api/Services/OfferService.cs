using Microsoft.EntityFrameworkCore;
using Npgsql;
using RealEstate.Api.Contracts;
using RealEstate.Api.Data;
using RealEstate.Api.Domain;
using RealEstate.Api.Errors;

namespace RealEstate.Api.Services;

public class OfferService(AppDbContext db)
{
    public async Task<OfferDto> SubmitAsync(int listingId, string buyerName, SubmitOfferRequest request, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        // FOR SHARE lets buyers bid at the same time but makes them wait for an accept or delete that is in
        // progress. Without it, a bid could slip in while the listing is being sold and stay Pending forever.
        var listing = (await db.Listings
            .FromSql($"""SELECT * FROM "Listings" WHERE "Id" = {listingId} FOR SHARE""")
            .AsNoTracking()
            .ToListAsync(cancellationToken))
            .SingleOrDefault()
            ?? throw ApiException.NotFound("Listing");

        if (listing.Status != ListingStatus.Active)
        {
            throw ApiException.Conflict("Listing is sold", "This home has been sold, so it no longer takes offers.");
        }

        var offer = new Offer
        {
            ListingId = listingId,
            BuyerName = buyerName,
            OfferAmount = Math.Round(request.OfferAmount!.Value, 2),
        };
        db.Offers.Add(offer);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: AppDbContext.OnePendingOfferPerBuyerIndex,
        })
        {
            // The unique index decides, not a query beforehand: two simultaneous requests would both pass a query.
            throw ApiException.Conflict(
                "Offer already pending",
                "You already have a pending offer on this listing. You can send a new one after the agent responds.");
        }

        await transaction.CommitAsync(cancellationToken);
        return ToDto(offer);
    }

    public async Task<OfferDto> RejectAsync(int offerId, CancellationToken cancellationToken)
    {
        var offer = await db.Offers.FirstOrDefaultAsync(o => o.Id == offerId, cancellationToken)
            ?? throw ApiException.NotFound("Offer");
        EnsurePending(offer);

        // Status is a concurrency token: UPDATE ... WHERE "Status" = 'Pending'. If the offer was accepted
        // in the meantime, this changes nothing and returns 409.
        offer.Status = OfferStatus.Rejected;
        await db.SaveChangesAsync(cancellationToken);

        return ToDto(offer);
    }

    /// <summary>Accepts one offer, sells the listing and rejects the other pending offers, all or nothing. Returns the listing id.</summary>
    public async Task<int> AcceptAsync(int offerId, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        var offer = await db.Offers.Include(o => o.Listing).FirstOrDefaultAsync(o => o.Id == offerId, cancellationToken)
            ?? throw ApiException.NotFound("Offer");
        EnsurePending(offer);
        var listing = offer.Listing!;

        // Step 1: sell the listing. UPDATE ... WHERE "Version" = <the version read above>. When two agents accept
        // different offers at once, both read the same version but only the first update matches a row.
        // The second matches none, EF Core throws DbUpdateConcurrencyException, and the API returns 409.
        listing.Status = ListingStatus.Sold;
        listing.Version++;
        await db.SaveChangesAsync(cancellationToken);

        // Step 2: accept the chosen offer, but only if it is still Pending.
        offer.Status = OfferStatus.Accepted;
        await db.SaveChangesAsync(cancellationToken);

        // Step 3: reject the competing offers with one UPDATE, without loading them.
        await db.Offers
            .Where(o => o.ListingId == listing.Id && o.Status == OfferStatus.Pending)
            .ExecuteUpdateAsync(set => set.SetProperty(o => o.Status, OfferStatus.Rejected), cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return listing.Id;
    }

    private static void EnsurePending(Offer offer)
    {
        if (offer.Status != OfferStatus.Pending)
        {
            throw ApiException.Conflict(
                "Offer already resolved",
                $"This offer was already {offer.Status.ToString().ToLowerInvariant()}.");
        }
    }

    private static OfferDto ToDto(Offer offer) =>
        new(offer.Id, offer.ListingId, offer.BuyerName, offer.OfferAmount, offer.Status, offer.CreatedAt);
}
