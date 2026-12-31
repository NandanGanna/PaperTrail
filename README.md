# PaperTrail

PaperTrail helps a document processing team find late orders, decide what to work on next and answer customers without sharing internal notes. Built with Next.js, TypeScript, Prisma and SQLite for Globeia’s internship assignment.

[Operations dashboard](https://papertrail-globeia.vercel.app/) · [Customer tracking](https://papertrail-globeia.vercel.app/track-order) · [Priority queue](https://papertrail-globeia.vercel.app/priority-queue)

Try customer tracking with **PT-1003** and **mei.tanaka@example.com**. To explore operations, enter any display name. Each visitor starts with a separate set of sample orders. All orders are fictional. Please use sample data only.

## Run locally

Use Node.js 24 and npm. From the repository root, run these three commands.

```sh
npm ci
npm run check
npm run dev
```

Open [localhost:3000](http://localhost:3000), enter a name for the audit trail and select **Continue to Dashboard**. Anyone can open [customer tracking](http://localhost:3000/track-order) without signing in.

`npm run check` runs setup and the tests. Setup generates a local session secret and Prisma Client, then builds a clean SQLite template from [orders.json](prisma/orders.json). Repeating setup preserves visitor edits in their separate files. Tests use a temporary database. Run `npm run lint`, `npx tsc --noEmit` and `npm run build` for additional checks.

## How the rules work

- The [date helpers](src/lib/domain/dates.ts) count Monday through Friday in UTC. Day one is the first working day after receipt. Public holidays are ignored. Police certificates take 10 working days, apostilles 7 and fingerprinting 3.
- [The reference date](src/lib/config.ts) defaults to 11 January 2027. To change it, set `REFERENCE_DATE=YYYY-MM-DD` in `.env` and restart. New history entries use the simulated date and UTC time of day. The clock stays in order even when two edits happen in the same millisecond.
- Overdue open orders are late. Those due today or within two working days are at risk. Holds keep the original deadline so the team can still see a missed target. Delivered orders never count as late or at risk.
- [The service](src/lib/services/orderService.ts) checks the stage the operator saw before applying a change. A stale request gets a 409. The server allows only the next stage, requires a reason for new holds and restores the previous stage on release. Prisma writes the change and its history together.
- References are unique. PT-1007 and PT-1008 stay separate despite matching customer details. PT-1009 keeps its missing hold reason and receives a warning. Tracking trims and normalizes the email and reference. It returns the same error for an unknown order and a mismatched email.
- A fresh import has 12 orders, 11 open, 4 late, 4 at risk and 2 on hold. Held orders can also be late or at risk.

## Part 2 · Choosing ten orders

The [queue](src/lib/domain/priority.ts) ranks up to ten orders the team can work on. Delivered orders leave the queue. Held orders appear separately with a suggested way to unblock them. That leaves nine actionable orders in the sample.

Missed deadlines carry the most weight. Late orders earn 100 points plus 15 per working day overdue. Orders due today get 80, tomorrow 60 and in two working days 50. Later deadlines earn up to 27. An approaching or missed customer deadline adds 15–40 points. Three or five calendar days without progress add 10 or 20 points. Ties go to the earlier due date, then receipt date, then reference.

A late certificate waiting on a government office can outrank a five-minute document check that would prevent another delay. I’d ask the lead which steps staff can influence, which deadlines are firm and how often to follow up on holds.

## Deployment and limits

A signed cookie gives each demo session a random ID for eight hours. The name is only an audit label. Two visitors using the same name get separate orders. Tabs in the same browser profile share a session. Signing out and starting again opens a fresh demo. To test isolation, open the demo in a private window alongside a normal window.

Customer tracking still requires the matching order reference and email. It shows the edits made in that browser session. Without a session it reads the original sample orders.

Local sessions use individual SQLite files in `prisma/`. On Vercel, `npm run vercel-build` creates the sample template. Only a successful change writes a private snapshot for that visitor. Each write checks the previous version to prevent conflicting updates and requests automatic expiry after one day. The app never opens the old shared demo snapshot.

A new Vercel project needs a private Blob store, its `BLOB_READ_WRITE_TOKEN` and a random server-only `DEMO_SESSION_SECRET` of at least 32 characters. Anyone can start a demo. Display names are self-reported and should never be used to authorize access to real records.

For real customer data, I would use individual staff accounts, rate limits, a managed relational database and retention controls. Copying the whole database per request only makes sense for this small demo. I’d also distinguish tasks staff can complete from those waiting on an external agency.

## Learning and verification

**New tool.** I learned Prisma by reading the schema, SQLite and transaction guides and modeling the relationship between an order and its history. The confusing part was that a query on the global client inside a transaction callback still runs outside that transaction. Using the callback’s transaction client keeps the changes together.

**AI use.** AI helped scaffold the app, write date logic, API handlers, UI components and tests, then review and prepare the deployment. The first implementation treated malformed JSON as an empty stage request, which could advance an order. The revised API rejects it. Regression tests cover that failure, duplicate advances, visitor isolation, customer privacy and conflicting saves. The review also checked a clean install, lint, TypeScript, the production build and the sample totals.

**Time.** The original implementation took about 3.5 hours. The subsequent AI-assisted review, fixes and deployment were separate.
