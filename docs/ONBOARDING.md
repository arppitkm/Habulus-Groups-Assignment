# Onboarding

Welcome. After this page you can run the app, find your way around the code and make a first change.

## 1. What the app does

- An **agent** creates, edits and deletes listings, and accepts or rejects offers.
- A **buyer** searches listings and sends offers on homes that are still available.
- When an agent accepts an offer, the home becomes **Sold** and all its other pending offers are **Rejected**. This is the
  most important rule in the app, and it must hold even when several people act at once.

```mermaid
erDiagram
    Listing ||--o{ Offer : receives
    Listing }o--o{ Amenity : has
    Listing {
        int Id
        string Title
        string City
        decimal AskingPrice
        string Status "Active or Sold"
        datetime CreatedAt
        int Version "changes with every edit"
    }
    Offer {
        int Id
        int ListingId
        string BuyerName
        decimal OfferAmount
        string Status "Pending, Accepted or Rejected"
        datetime CreatedAt
    }
    Amenity {
        int Id
        string Name
    }
```

All amounts are Indian Rupees.

## 2. Set up your computer

| Tool | Version | macOS |
| --- | --- | --- |
| .NET SDK | 10 | `brew install dotnet@10` |
| Node.js | 22.12 or newer | `brew install node@22` |
| PostgreSQL | 18 | `brew install postgresql@18`, then `brew services start postgresql@18` |
| Bruno, to call the API | any recent | `brew install --cask bruno` |

On Windows or Linux, use the installers from each tool's website. If you have Docker, you can skip all of this and run
`docker compose up --build`.

Homebrew does not put `dotnet@10` on your path. Add this to `~/.zshrc`:

```bash
export PATH="/opt/homebrew/opt/dotnet@10/bin:$PATH" DOTNET_ROOT="/opt/homebrew/opt/dotnet@10/libexec"
```

## 3. Run it

Start the API:

```bash
cd server && dotnet run --project src/RealEstate.Api
```

Start the client in a second terminal:

```bash
cd client && npm ci && npm run dev
```

Open <http://localhost:5173>. Then try this, it shows the whole app in two minutes:

1. As **Buyer**, open "Worli Sea-Face Sky Penthouse" and send an offer.
2. Switch to **Agent** at the top right. The home now shows 3 pending offers.
3. Open them and accept one. The home is sold, and the others are rejected.
4. Switch back to **Buyer** and open the home again to see the result.

To test a conflict, open the Agent page in two tabs, start editing the same listing in both, and save both.

| Address | What |
| --- | --- |
| <http://localhost:5173> | App |
| <http://localhost:5080/scalar> | API docs, generated from the code |
| <http://localhost:5080/health> | Is the API connected to the database? |

## 4. Find your way around

```
server/src/RealEstate.Api
  Controllers/   Routes, roles and status codes. No logic.
  Services/      The rules: ListingService and OfferService. Start reading here.
  Contracts/     What goes in and out of the API, with validation.
  Domain/        The tables as C# classes.
  Data/          Database mapping, migrations and sample data.
  Auth/          JWT creation and checking.
  Errors/        Turns exceptions into ProblemDetails.
server/tests     Calls the real API with a real PostgreSQL.

client/src
  buyer/         Buyer page.
  agent/         Agent page.
  components/    Shared parts, such as Dialog and MoneyInput.
  api/           client.ts sends requests and holds the token. queries.ts has one hook per endpoint.
  lib/           Formatting, filters in the address bar, debounced input.
  styles/        Plain CSS. Colors and fonts are variables in base.css.

bruno/           One request per API case, with tests.
```

### Follow one click: "Accept offer"

1. [`OfferList.tsx`](../client/src/agent/OfferList.tsx) asks for confirmation and calls `useAcceptOffer`.
2. [`queries.ts`](../client/src/api/queries.ts) sends `POST /api/offers/{id}/accept`, then refreshes listings and the summary.
3. [`OffersController`](../server/src/RealEstate.Api/Controllers/OffersController.cs) checks that the user is an agent.
4. [`OfferService.AcceptAsync`](../server/src/RealEstate.Api/Services/OfferService.cs) sells the listing, accepts the offer
   and rejects the others, all in one transaction.
5. If someone else was faster, EF Core throws `DbUpdateConcurrencyException`.
   [`ApiExceptionHandler`](../server/src/RealEstate.Api/Errors/ApiExceptionHandler.cs) turns it into a 409, and the dialog explains it.

## 5. Call the API with Bruno

1. Open Bruno, choose **Open Collection** and select the `bruno` folder.
2. Choose the **Local** environment at the top right.
3. Run the whole collection. The folders are numbered because later requests use tokens and ids from earlier ones.

Each request has a **Docs** tab that explains it. You can run the collection as often as you like. Each run leaves one sold
listing behind.

## 6. Make a change

1. Create a branch from `main`, such as `feature/10-short-name` or `fix/short-name`.
2. Make the change and add a test for it.
3. Run the checks:

   ```bash
   cd server && dotnet format && dotnet test
   ```

   ```bash
   cd client && npm run lint && npm test && npm run build
   ```

4. Commit with a prefix that says what kind of change it is: `feat:`, `fix:`, `test:`, `docs:` or `chore:`.
5. Open a pull request. CI must be green before it is merged into `main`.

### Common tasks

**Change a table.** Edit the class in `Domain/` and, if needed, `AppDbContext`. Then create a migration. The API applies it
on the next start.

```bash
cd server && dotnet tool restore && dotnet ef migrations add AddSomething --project src/RealEstate.Api
```

**Add an endpoint.** Add the request and response to `Contracts/`, the rule to a service and the route to a controller. Then
add a test, a Bruno request and a hook in `queries.ts`.

**Refuse a request.** Throw `ApiException.Conflict("Short title", "What the user can do about it.")` in a service. The user
sees this text, so write it for them.

**Start again with fresh data.** Stop the API, run this and start the API again:

```bash
dropdb habulus_realestate
```

With Docker: `docker compose down --volumes`.

## 7. Rules that are easy to break

- **Change a listing through `Version`.** An update that skips it can silently overwrite someone else's work.
- **Lock the listing before you read its status** if you then write something that depends on it. See `SubmitAsync`.
- **Don't test with EF's in-memory database.** It ignores transactions, locks and unique indexes, which is what matters here.
- **Send writes through `useWrite`** in `queries.ts`. It stops double clicks and refreshes the screen.
- **Use `money()` for amounts**, so every price looks like ₹1,25,00,000.

## 8. When something goes wrong

| Problem | Solution |
| --- | --- |
| `dotnet` is not found or has the wrong version | Check the path from step 2. `dotnet --version` must start with `10.` |
| API: `Failed to connect to 127.0.0.1:5432` | PostgreSQL is not running. Try `brew services start postgresql@18` |
| API: `password authentication failed` or `role … does not exist` | Set `ConnectionStrings__Default`, see the [README](../README.md#without-docker) |
| The first start logs `fail` lines about the database or `__EFMigrationsHistory` | Normal. EF Core looks for the database before it creates it |
| `address already in use` on 5080 or 5173 | Another copy is running, perhaps in Docker. Stop it |
| The app says "The server could not finish this" | The API is not running. Look at its terminal |
| Everything returns 401 in Bruno | Run the two login requests first |
