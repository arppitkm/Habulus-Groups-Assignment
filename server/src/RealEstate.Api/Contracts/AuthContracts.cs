using System.ComponentModel.DataAnnotations;
using RealEstate.Api.Auth;
using RealEstate.Api.Domain;

namespace RealEstate.Api.Contracts;

public record LoginRequest(
    [Required(ErrorMessage = "Enter a user name.")]
    [StringLength(FieldLimits.UserNameLength, ErrorMessage = "The user name can have at most {1} characters.")]
    [RegularExpression(FieldLimits.NoControlCharacters, ErrorMessage = "The user name contains characters that are not allowed.")]
    string UserName,

    [Required(ErrorMessage = "Choose a role: Buyer or Agent.")]
    [AllowedValues(Roles.Buyer, Roles.Agent, ErrorMessage = "The role must be Buyer or Agent.")]
    string Role);

public record LoginResponse(string Token, string UserName, string Role, DateTime ExpiresAt);
