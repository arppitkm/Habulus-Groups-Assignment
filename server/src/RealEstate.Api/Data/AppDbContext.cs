using Microsoft.EntityFrameworkCore;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    /// <summary>Partial unique index that allows one Pending offer per buyer per listing.</summary>
    public const string OnePendingOfferPerBuyerIndex = "IX_Offers_OnePendingPerBuyer";

    public DbSet<Listing> Listings => Set<Listing>();

    public DbSet<Amenity> Amenities => Set<Amenity>();

    public DbSet<Offer> Offers => Set<Offer>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Listing>(listing =>
        {
            listing.Property(l => l.Title).HasMaxLength(FieldLimits.TitleLength);
            listing.Property(l => l.City).HasMaxLength(FieldLimits.CityLength);
            listing.Property(l => l.AskingPrice).HasPrecision(14, 2);
            listing.Property(l => l.Status).HasConversion<string>().HasMaxLength(FieldLimits.StatusLength);
            listing.Property(l => l.CreatedAt).HasDefaultValueSql("now()");
            listing.Property(l => l.Version).IsConcurrencyToken();

            listing.HasIndex(l => l.City);
            listing.HasIndex(l => l.AskingPrice);
            listing.HasIndex(l => l.CreatedAt);

            listing.HasMany(l => l.Amenities)
                .WithMany(a => a.Listings)
                .UsingEntity("ListingAmenities");

            listing.ToTable(table =>
            {
                table.HasCheckConstraint("CK_Listings_AskingPrice", "\"AskingPrice\" > 0");
                table.HasCheckConstraint("CK_Listings_Status", "\"Status\" IN ('Active', 'Sold')");
            });
        });

        modelBuilder.Entity<Amenity>(amenity =>
        {
            amenity.Property(a => a.Name).HasMaxLength(50);
            amenity.HasIndex(a => a.Name).IsUnique();
        });

        modelBuilder.Entity<Offer>(offer =>
        {
            offer.Property(o => o.BuyerName).HasMaxLength(FieldLimits.UserNameLength);
            offer.Property(o => o.OfferAmount).HasPrecision(14, 2);
            offer.Property(o => o.CreatedAt).HasDefaultValueSql("now()");

            // Also a concurrency token, so "accept" and "reject" on the same offer cannot both win.
            offer.Property(o => o.Status)
                .HasConversion<string>()
                .HasMaxLength(FieldLimits.StatusLength)
                .IsConcurrencyToken();

            offer.HasOne(o => o.Listing)
                .WithMany(l => l.Offers)
                .HasForeignKey(o => o.ListingId)
                .OnDelete(DeleteBehavior.Cascade);

            offer.HasIndex(o => new { o.ListingId, o.CreatedAt });

            // Last line of defence against double-selling: one Accepted offer per listing.
            offer.HasIndex(o => o.ListingId, "IX_Offers_OneAcceptedPerListing")
                .IsUnique()
                .HasFilter("\"Status\" = 'Accepted'");

            offer.ToTable(table =>
            {
                table.HasCheckConstraint("CK_Offers_OfferAmount", "\"OfferAmount\" > 0");
                table.HasCheckConstraint("CK_Offers_Status", "\"Status\" IN ('Pending', 'Accepted', 'Rejected')");
            });
        });
    }
}
