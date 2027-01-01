# Decisions

Each decision, the reason for it and what was rejected. The most important part is [Concurrency](#concurrency).

## Contents

[Tools](#tools) · [Data](#data) · [Search](#search) · [Concurrency](#concurrency) · [Login](#login) · [Errors](#errors) ·
[Where the assignment left room](#where-the-assignment-left-room) · [Client](#client) · [Tests and delivery](#tests-and-delivery) ·
[Known limits](#known-limits)

## Tools

| Decision | Reason |
| --- | --- |
| **.NET 10** | The assignment asks for .NET 8 or newer. .NET 8 and 9 stopped getting security fixes in November 2026. .NET 10 is the current long-term version. |
| **PostgreSQL** | Real row locks, partial unique indexes and `ILIKE`. SQLite lacks row locks, so the concurrency rules could not be shown properly. |
| **EF Core, code first** | Required. Migrations are reviewed like other code. |
| **One API project with folders** | Services hold the rules and controllers stay thin. Separate projects, repositories or MediatR would add files but no benefit at this size. `DbContext` already is a unit of work with repositories. |
| **React with Vite, TypeScript strict** | Fast, standard, and types catch a changed API field at build time. |
| **TanStack Query** | Handles caching, loading states, cancelled requests and refreshing after a change. Redux would mean writing that by hand. |
| **Plain CSS with variables** | One visual style and few screens. No UI library, because a template look would not feel premium. |

## Data

| Decision | Reason |
| --- | --- |
| **`Version` is an integer that the code increases** | The client sees it, sends it back and can explain it. PostgreSQL's built-in `xmin` would also work, but ties the API to one database. |
| **Statuses are stored as text, with a check constraint** | Readable in the database. Numbers would change their meaning if the enum were reordered. |
| **Money is `decimal(14,2)`** | `double` can't store amounts exactly. The limit for an amount is ₹1,000 crore, which catches typing mistakes. |
| **Unique index: one Accepted offer per listing** | Last line of defense against selling twice, even if the code has a bug. |
| **Unique index: one Pending offer per buyer and listing** | Stops accidental double bids. It ignores case, so "Aarav" and "aarav" are the same buyer. |
| **Dates are stored in UTC and shown in local time** | The same moment everywhere. |
| **City stays a text column** | As the assignment describes it. A new listing reuses the existing spelling, so "mumbai" does not become a second city in the summary. |

## Search

Filtering, sorting, counting and paging happen in PostgreSQL. Only the requested page reaches the API.

**All selected amenities.** The service adds one condition per amenity, which becomes:

```sql
WHERE l."City" ILIKE @city ESCAPE '\' AND l."AskingPrice" <= @maxPrice AND l."Status" = @status
  AND EXISTS (SELECT 1 FROM "ListingAmenities" … WHERE … a."Id" = @first)
  AND EXISTS (SELECT 1 FROM "ListingAmenities" … WHERE … a."Id" = @second)
```

- `amenityIds.Contains(a.Id)` was rejected. It means "has **any** of them", the classic mistake in this exercise.
- `GROUP BY … HAVING COUNT(DISTINCT …) = n` is also correct, but harder to combine with the other filters.

**Other choices**

- **`Id` is always the last sort column.** Without it, two homes with the same price can swap places between pages, so one
  appears twice and another never.
- **`%` and `_` are escaped** in the city filter, so they match literally instead of everything.
- **Everything is a parameter.** No user text becomes part of the SQL.
- **The summary groups listings and offers separately, then joins.** Joining first would repeat a listing once per offer
  and inflate the counts. A left join keeps cities without offers.
- **Listing details use a split query.** One join of 5 amenities and 20 offers would return 100 rows.

## Concurrency

Two agents accept different offers on the same home at the same moment:

```mermaid
sequenceDiagram
    participant A as Agent A
    participant DB as PostgreSQL
    participant B as Agent B
    A->>DB: read offer 1 and listing (Version 1)
    B->>DB: read offer 2 and listing (Version 1)
    A->>DB: UPDATE Listings SET Sold, Version 2 WHERE Version = 1
    Note over DB: 1 row. A now holds the row lock.
    B->>DB: UPDATE Listings SET Sold, Version 2 WHERE Version = 1
    Note over DB: B waits for A
    A->>DB: accept offer 1, reject the others, COMMIT
    Note over DB: B's update is checked again: Version is 2, so 0 rows
    DB-->>B: nothing changed: roll back, 409 Conflict
```

These are the statements `AcceptAsync` runs, inside one transaction:

```sql
UPDATE "Listings" SET "Status" = 'Sold', "Version" = 2 WHERE "Id" = @id AND "Version" = 1;
UPDATE "Offers"   SET "Status" = 'Accepted'           WHERE "Id" = @offer AND "Status" = 'Pending';
UPDATE "Offers"   SET "Status" = 'Rejected'           WHERE "ListingId" = @id AND "Status" = 'Pending';
```

| Decision | Reason |
| --- | --- |
| **Optimistic locking for accept and edit** | Conflicts are rare, and nobody should hold a lock while a person is thinking. The loser gets a clear 409 instead of waiting. |
| **The listing is updated first** | It decides the winner before anything else changes. Every operation that locks a listing and its offers does so in this order, which avoids deadlocks. |
| **`Offer.Status` is a concurrency token too** | If one agent accepts and another rejects the same offer, only one succeeds. |
| **`FOR SHARE` when an offer is submitted** | Without it, this can happen: the buyer's request reads "Active", an agent sells the home, then the offer is saved. It would stay pending forever on a sold home. `FOR SHARE` lets buyers bid in parallel and only waits for a sale or a delete. |
| **`FOR UPDATE` when a listing is deleted** | Otherwise an offer could arrive between "no pending offers" and the delete, and disappear with the listing. |
| **Default isolation level (Read Committed)** | The version check and the locks cover each case. Serializable would also be correct, but it can fail at any statement and needs retry code everywhere. |
| **An edit claims the version before it changes amenities** | In one `SaveChanges`, EF Core inserts the amenities first. Two simultaneous edits then fail with a duplicate key (500) instead of a conflict (409). See the AI Usage Note in the [README](../README.md#ai-usage-note). |

## Login

| Decision | Reason |
| --- | --- |
| **Name and role, no password** | The assignment describes exactly this. It is a demo login, not real security. |
| **Roles are checked by the API** | Hiding a button is not protection. The listings controller is agent-only by default, and public endpoints opt out, so a forgotten attribute fails safely. |
| **The buyer's name comes from the token** | A name in the request body would let anyone bid as someone else. |
| **The signing key comes from configuration** | The API does not start without a key of at least 32 characters. The key in the repository is for local development only. |
| **The token lives in `sessionStorage`** | It survives a reload, and each tab has its own user. That makes it easy to test a buyer and an agent side by side. |

## Errors

- **Every error is ProblemDetails (RFC 7807)**, including 401, 403, 404 and broken JSON. The client needs one way to read them.
- **Services throw, one handler translates.** Controllers stay free of `try` and `catch`.
- **Messages tell the user what to do next**, because the client shows them as they are.
- **Unknown errors return a plain 500** without internal details.

| Code | Meaning here |
| --- | --- |
| 400 | The input is wrong, or the listing is sold and can't be edited |
| 401 / 403 | Not logged in / logged in with the wrong role |
| 409 | The request was fine, but the data has changed or a rule blocks it now |

## Where the assignment left room

| Question | Choice | Reason |
| --- | --- | --- |
| Delete a listing with pending offers: block or reject them? | Block, 409 | Buyers get an answer. The message leads the agent to the offers. |
| Which offers count for the average? | All of them | It shows what buyers were willing to pay. Counting only open offers would make the number jump after every sale. |
| Can a buyer have several offers on one home? | One pending at a time | After a rejection, a new one is possible. |
| Can an offer be above the asking price? | Yes | That is normal in a bidding situation. |
| Who may edit a listing? | Every agent | The data model has no owner. |
| Who can see offers? | The details endpoint returns them to everyone | The assignment puts offers in this response. The buyer page shows only the buyer's own offer and how many others are waiting. |

## Client

| Decision | Reason |
| --- | --- |
| **Filters live in the address bar** | A search survives a reload, works with the Back button and can be shared. |
| **350 ms debounce** | One request per word instead of one per letter. Older requests are cancelled, so a slow answer can't replace a newer one. |
| **The edit form keeps the version it opened with** | If a refresh replaced it in the background, the conflict would go unnoticed and someone's changes would be lost. |
| **After a 409, typed text stays** | The agent decides when to load the latest version. |
| **Accept and Delete ask first** | Neither can be undone. The dialog says what will happen. |
| **Offers refresh every 15 seconds** | Simple and enough here. SignalR would be the next step. |
| **Drawn homes instead of photos** | Stock photos would look like the real homes. Each picture is drawn from the listing: lit windows mean available, dark means sold, and a pool or balcony shows when the home has one. |
| **₹ with Indian grouping, and words** | ₹42,00,00,000 is easy to misread, so forms also say "₹42 crore". |
| **Two extra fonts, only for ₹** | The main fonts lack the symbol, so it would look different on every computer. |
| **Native `<dialog>`** | The browser handles focus, Escape and the page behind it. |

## Tests and delivery

- **Tests call the real API with a real PostgreSQL.** In-memory databases ignore locks, transactions and unique indexes, so
  they would pass even if the concurrency code were broken.
- **The concurrency tests send requests at the same time** and then check the data, not only the status codes.
- **CI runs both test suites and starts the Docker setup** for every pull request.
- **Ten pull requests, one topic each.** `main` has a short history in which every step works.
- **Migrations run when the API starts**, so the reviewer needs no extra command.

## Known limits

These are fine for this assignment. In production they would change:

- **Login** needs real accounts and passwords, or an identity provider, and short tokens with refresh.
- **Migrations at startup** become a separate deployment step when several copies of the API run.
- **City search** with `ILIKE '%text%'` can't use a normal index. With many listings it needs a trigram index (`pg_trgm`).
- **High page numbers** get slower with `OFFSET`. Paging by the last seen value fixes that.
- **Offers in the public details response** should be limited to agents and the buyer who made them.
- **There is no record of who accepted or changed something.** Real sales need one.
