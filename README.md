# Real Estate Listing & Offer Platform

Agents list homes, buyers search them and send offers, and an agent accepts one. Accepting sells the home and
rejects every other pending offer in one transaction, even when two agents act at the same moment.

**Stack:** ASP.NET Core Web API (.NET 10), EF Core, PostgreSQL 18, React 19 with TypeScript.

| Buyer | Agent |
| --- | --- |
| ![Buyer page with search filters](docs/images/buyer.png) | ![Agent page with city summary and listings](docs/images/agent.png) |

- **New to the project?** Start with [docs/ONBOARDING.md](docs/ONBOARDING.md).
- **Why is it built like this?** Every decision and its reason is in [docs/DECISIONS.md](docs/DECISIONS.md).

## Run it

### With Docker

```bash
docker compose up --build
```

Open <http://localhost:8080>. API docs are at <http://localhost:5080/scalar>.

### Without Docker

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download), [Node.js](https://nodejs.org) 22.12 or newer, and
PostgreSQL running on `localhost:5432`.

```bash
cd server && dotnet run --project src/RealEstate.Api
```

In a second terminal:

```bash
cd client && npm ci && npm run dev
```

Open <http://localhost:5173>. The API creates the database, applies the migrations and adds 15 listings, 5 amenities
and 5 offers on the first start.

The default connection uses your operating system user without a password. If your PostgreSQL needs a login, set it
before you start the API:

```bash
export ConnectionStrings__Default="Host=localhost;Database=habulus_realestate;Username=postgres;Password=postgres"
```

There are no accounts. Switch between **Buyer** and **Agent** at the top right, and select the name to bid as someone else.

## Tests

```bash
cd server && dotnet test
```

```bash
cd client && npm run lint && npm test
```

Server tests run against a real PostgreSQL. They create their own database and drop it afterwards. If your PostgreSQL
needs a login, set `TEST_DB_CONNECTION` (without a database name).

The three tests the assignment asks for:

| Requirement | Test |
| --- | --- |
| (a) Listings must have **all** selected amenities | [`SearchTests`](server/tests/RealEstate.Api.Tests/SearchTests.cs): `Amenity_filter_returns_only_listings_that_have_every_selected_amenity` |
| (b) Accepting rejects the competing offers atomically | [`OfferTests`](server/tests/RealEstate.Api.Tests/OfferTests.cs): `Accepting_an_offer_sells_the_listing_and_rejects_the_other_pending_offers` |
| (c) Simultaneous changes return 409 Conflict | [`OfferTests`](server/tests/RealEstate.Api.Tests/OfferTests.cs): `Two_agents_accepting_different_offers_at_once_gives_one_success_and_one_409`, and [`ListingTests`](server/tests/RealEstate.Api.Tests/ListingTests.cs): `Simultaneous_edits_let_one_agent_win_and_return_409_to_the_others` |

## API

Try every endpoint with [Bruno](https://www.usebruno.com): open the `bruno` folder as a collection, choose the **Local**
environment and run the collection. Requests run in order and pass tokens and ids along.

| Endpoint | Who | Notes |
| --- | --- | --- |
| `POST /api/auth/login` | Anyone | Name and role in, JWT out |
| `GET /api/listings` | Anyone | City, maximum price, status, amenities, sort and page, all in SQL |
| `GET /api/listings/{id}` | Anyone | With amenities and offers, oldest offer first |
| `POST /api/listings` | Agent | |
| `PUT /api/listings/{id}` | Agent | 400 when sold, 409 when `version` is out of date |
| `DELETE /api/listings/{id}` | Agent | 409 when sold or when offers are pending |
| `POST /api/listings/{id}/offers` | Buyer | 409 when sold or when the buyer already has a pending offer |
| `PATCH /api/offers/{id}/reject` | Agent | 409 when already accepted or rejected |
| `POST /api/offers/{id}/accept` | Agent | 409 when someone else was faster |
| `GET /api/analytics/summary` | Agent | Active, sold and average offer per city |
| `GET /api/amenities` | Anyone | For the filters and the listing form |

Errors are RFC 7807 ProblemDetails.

## Key decisions

- **Accepting an offer uses one transaction and optimistic locking.** The first statement is
  `UPDATE "Listings" … WHERE "Version" = <the version read>`. Two agents can read the same version, but only one update
  matches a row. The other transaction rolls back and returns 409.
- **The database also guards the rules.** Partial unique indexes allow one accepted offer per listing and one pending
  offer per buyer, so a future bug in the code still can't sell a home twice.
- **A new offer takes a `FOR SHARE` lock on the listing.** Buyers don't block each other, but an offer can't slip in
  while the home is being sold and stay pending forever.
- **"All selected amenities" is one `EXISTS` per amenity, joined with `AND`.** `Contains` would mean "any of them".
- **The buyer's name comes from the token**, never from the request, so nobody can bid as someone else.
- **Deleting is blocked while offers are pending.** An agent should answer buyers instead of making offers disappear.

[docs/DECISIONS.md](docs/DECISIONS.md) covers the rest, including known limits.

## AI Usage Note

- **Built with AI help:** Claude Code generated most of the first version of the API, the React client, the tests, the
  Bruno collection and the documentation, based on the assignment and my requirements for stack, currency and design.
- **Tested with AI help:** it also wrote scripts for end-to-end checks in a real browser. These found problems that unit
  tests had missed, such as a double click creating two listings.
- **A bug in AI-generated code:** the first `PUT /api/listings/{id}` saved the listing and its amenities with a single
  `SaveChanges`. EF Core sent the `INSERT INTO "ListingAmenities"` statements *before* the `UPDATE "Listings"` that checks
  `Version`. When two agents added the same amenity at once, the second hit a duplicate key and got a **500 instead of a
  409**. The concurrency test exposed it.
- **The fix:** [`UpdateAsync`](server/src/RealEstate.Api/Services/ListingService.cs) now opens a transaction and claims the
  version first. A stale edit stops there, before any amenity is written. To see the original failure, remove the first
  `SaveChangesAsync` call in `UpdateAsync` and run `Simultaneous_edits_let_one_agent_win_and_return_409_to_the_others`.
