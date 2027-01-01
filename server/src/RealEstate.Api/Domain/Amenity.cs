namespace RealEstate.Api.Domain;

public class Amenity
{
    public int Id { get; set; }

    public required string Name { get; set; }

    public List<Listing> Listings { get; set; } = [];
}
