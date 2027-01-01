using System.ComponentModel.DataAnnotations;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Contracts;

/// <summary>There is no buyer name here on purpose: it comes from the token, so nobody can bid as someone else.</summary>
public record SubmitOfferRequest(
    [Required(ErrorMessage = "Enter an offer amount.")]
    [Range(FieldLimits.MinMoney, FieldLimits.MaxMoney, ErrorMessage = "The offer must be between ₹1 and ₹1,000 crore.")]
    decimal? OfferAmount);
