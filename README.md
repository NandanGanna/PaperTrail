# PaperTrail — Order Tracking & Operations Management System

PaperTrail is a full-stack order tracking and operations management application built for processing official documents (**Police Certificates**, **Apostilles**, and **Fingerprinting**). It replaces spreadsheet-based tracking with a relational SQLite database, server-side SLA and workflow enforcement, an internal operations dashboard, a transparent daily priority queue, and a privacy-safe public customer tracking portal.

---

## Features

### 1. Operations Dashboard (`/`)
- **Live Summary Cards**: Total Orders, Active Orders, Delivered Orders, Late Orders, At-Risk Orders, and Orders On Hold.
- **Data-Quality Alerting**: Flags legacy records with incomplete metadata (e.g. `PT-1009`, an existing `ON_HOLD` order imported without a hold reason) while keeping the seed idempotent and non-blocking.
- **Search, Filtering & Sorting**: Search by order reference or customer name; filter by service, stage, or calculated risk status (`Late`, `At Risk`, `On Track`, `Delivered`); sort by due date; paginate results.
- **Order Detail Drawer & Audit Trail**: Displays customer info, SLA due date, 5-stage visual timeline, hold metadata, and complete chronological `OrderHistory`.
- **Validated Order Management**: Move orders one stage forward, place orders on hold (with a mandatory reason), or remove holds (restoring `heldFrom`), all backed by confirmation dialogs and transactional API routes.

### 2. Customer Order Tracking Portal (`/track-order`)
- **Reference + Email Verification**: Normalizes email input (trimming whitespace and converting to lowercase) and order reference before lookup.
- **Plain-English Progress**: Translates internal stages into customer-friendly descriptions (e.g., `DOCS_CHECKED` → *"Your documents are being checked."*).
- **Privacy & Security**: Never exposes internal hold reasons, `heldFrom`, staff names, internal history, or other customers' records. Returns a generic error for any invalid reference/email combination.

### 3. Today's Priority Queue (`/priority-queue`)
- **Transparent Top-10 Ranking**: Scores and ranks open, actionable orders so an operations lead can focus on the 10 highest-priority items first.
- **Decision-Support Framing**: Clearly documented as a decision-support aid rather than an automatic decision-maker, showing exact point breakdowns and suggested next actions.
- **Hold Separation**: Excludes `DELIVERED` orders and separates `ON_HOLD` orders into a dedicated section so normal processing steps are never recommended for blocked orders.

---

## Technology Stack

- **Frontend**: Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide React
- **Backend**: Next.js API Route Handlers, TypeScript
- **ORM & Database**: Prisma ORM (`@prisma/client`) with SQLite (`prisma/dev.db`)
- **Testing**: Vitest

---

## Project Architecture

```text
├── prisma/
│   ├── schema.prisma          # Relational schema (Order, OrderHistory, enums)
│   └── seed.ts                # Idempotent 12-order seed script + data-quality warnings
├── src/
│   ├── app/
│   │   ├── api/               # Next.js REST API routes with server-side validation
│   │   │   ├── dashboard/stats/route.ts
│   │   │   ├── orders/route.ts
│   │   │   ├── orders/[reference]/route.ts
│   │   │   ├── orders/[reference]/stage/route.ts
│   │   │   ├── orders/[reference]/hold/route.ts
│   │   │   ├── orders/[reference]/unhold/route.ts
│   │   │   ├── orders/[reference]/history/route.ts
│   │   │   ├── priority-queue/route.ts
│   │   │   └── track/route.ts
│   │   ├── priority-queue/page.tsx
│   │   ├── track-order/page.tsx
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/            # Reusable UI components (AppShell, Table, Drawer, Modals)
│   └── lib/
│       ├── api/errorResponse.ts
│       ├── config.ts          # Central configurable REFERENCE_DATE (2027-01-11)
│       ├── domain/
│       │   ├── constants.ts   # Service targets, stage order, customer descriptions
│       │   ├── dates.ts       # UTC working-day arithmetic
│       │   ├── orders.ts      # Status classification, transition & hold validation
│       │   └── priority.ts    # Priority queue scoring & separation logic
│       ├── prisma.ts          # Singleton PrismaClient
│       └── services/orderService.ts  # Transactional DB operations
└── tests/
    ├── businessRules.test.ts  # Unit tests for dates, SLA status, transitions, priority
    └── orderService.test.ts   # Integration tests with Prisma & SQLite transactions
```

---

## Database Schema

Defined in `prisma/schema.prisma`:

- **`orders` (`Order`)**: `id`, `reference` (unique), `customerName`, `email`, `service` (`POLICE_CERT | APOSTILLE | FINGERPRINT`), `receivedOn`, `stage` (`RECEIVED | DOCS_CHECKED | SUBMITTED | ISSUED | DELIVERED | ON_HOLD`), `stageSince`, `neededBy` (nullable), `heldFrom` (nullable), `holdReason` (nullable), `createdAt`, `updatedAt`.
- **`order_history` (`OrderHistory`)**: `id`, `orderId` (foreign key to `orders.id` with `onDelete: Cascade`), `action`, `previousStage` (nullable), `newStage`, `reason` (nullable), `changedBy`, `createdAt`.

Every stage change, hold placement, and hold removal executes inside a `prisma.$transaction(...)` so the order update and audit log entry succeed or fail together.

---

## Installation & Running (3 Commands)

**Prerequisites**: Node.js 20+ and npm.

After cloning the repository:

```bash
npm install
npm run setup
npm run dev
```

- `npm run setup` pushes the Prisma schema to SQLite (`prisma/dev.db`) and seeds the 12 sample orders (printing a data-quality warning for `PT-1009`).
- Open [http://localhost:3000](http://localhost:3000) for the **Operations Dashboard**.
- Open [http://localhost:3000/priority-queue](http://localhost:3000/priority-queue) for **Today's Priority Queue**.
- Open [http://localhost:3000/track-order](http://localhost:3000/track-order) for the **Customer Tracking Page**.

### Running Automated Tests

```bash
npm test
```

---

## Business Rules & Assumptions

### Service Targets & Working-Day Calculations
- **Service Targets**:
  - `POLICE_CERT`: 10 working days
  - `APOSTILLE`: 7 working days
  - `FINGERPRINT`: 3 working days
- **Working Days**: Monday through Friday only; public holidays are ignored.
- **Day 1 Rule**: Day 1 is the first working day **after** `receivedOn`. All date math runs in UTC midnight (`src/lib/domain/dates.ts`) to avoid local timezone drift.
- **Central Reference Date**: Configured in `src/lib/config.ts` (`REFERENCE_DATE = 2027-01-11`, overridable via `REFERENCE_DATE` env var).

### Order Status & Hold Assumption
- **Late**: Due date has passed (`workingDaysRemaining < 0`) and stage is not `DELIVERED`.
- **At Risk**: Due today (`0`) or within the next 2 working days (`1` or `2`), and stage is not `DELIVERED`.
- **On Track**: More than 2 working days remaining and not `DELIVERED`.
- **Delivered**: Reached `DELIVERED`.
- **Hold SLA Assumption**: Per initial implementation scope, placing an order `ON_HOLD` **does not pause or extend** its original SLA due date.

### Stage & Hold Validation
- Stages progress strictly one step at a time: `RECEIVED → DOCS_CHECKED → SUBMITTED → ISSUED → DELIVERED`.
- Skipping stages, moving backwards, or modifying `DELIVERED` orders is rejected on the server (`400 Bad Request`).
- Putting an order `ON_HOLD` requires a non-empty `reason` and saves the prior stage in `heldFrom`. Removing a hold restores `heldFrom` and clears `heldFrom` and `holdReason`.

---

## Priority Algorithm Explanation

The priority queue (`src/lib/domain/priority.ts`) uses an additive, transparent point model:

1. **SLA Urgency**:
   - **Late**: `+100` base + `+15` per working day overdue.
   - **Due Today**: `+80`.
   - **Due in 1–2 Working Days**: `+60` (1 day left) or `+50` (2 days left).
   - **On Track**: Up to `+27` decaying as the due date gets further away.
2. **Customer `neededBy` Approaching**:
   - Past `neededBy`: `+40`
   - Within 2 working days: `+30`
   - Within 5 working days: `+15`
3. **Stage Stagnation** (calendar days in current stage):
   - `>= 5` days: `+20`
   - `>= 3` days: `+10`

Ties break by earliest `dueDate`, then earliest `receivedOn`, then `reference`.

### Scenario Where the Priority Algorithm Might Make a Bad Recommendation
Suppose a `POLICE_CERT` order is `LATE` (`+115` points) and sits at `SUBMITTED`, waiting on an external government registry that cannot be expedited by internal staff. Meanwhile, a `FINGERPRINT` order due tomorrow (`+60` points) is still at `RECEIVED` and only needs a 5-minute internal document check to stay on track. Because the algorithm weights "Late" heavily without knowing whether the bottleneck is **internal (actionable)** vs. **external (waiting on a third party)**, it may push an unactionable late order above an urgent order the team could actually unblock today.

### Questions to Ask to Improve the Prioritization System
1. Which stages represent **internal work** (e.g., `RECEIVED`, `DOCS_CHECKED`) versus **external waiting** (e.g., `SUBMITTED` to a government agency)?
2. Should estimated **effort/time to complete** the next step be factored in so quick wins aren't starved?
3. Are certain customers (e.g., enterprise/expedited tiers) or specific `neededBy` deadlines contractual vs. informational?
4. How long should an `ON_HOLD` order remain unresolved before it triggers a high-priority customer follow-up queue?

---

## Learning Reflection: Prisma ORM

- **How it was learned**: Read Prisma's schema modeling, SQLite datasource setup, and `$transaction` API documentation, then applied them to model the `Order` → `OrderHistory` one-to-many relationship and transactional stage updates.
- **One confusing concept**: Understanding how Prisma's interactive `$transaction(async (tx) => ...)` isolates queries and why you must use the `tx` client (rather than the global `prisma` instance) inside the callback—otherwise, queries run outside the transaction and can deadlock SQLite or break atomicity.

---

## AI Usage & Verification

- **How AI tools were used**: Used to scaffold the Next.js + Prisma project structure, implement the UTC working-day utilities, build the API route handlers and UI components, and generate the Vitest suite.
- **What was verified**: Verified all 14+ business rules via `npm test` (17 passing unit and Prisma integration tests), type-checked with `npx tsc --noEmit`, seeded the SQLite database (`npm run db:seed`), and verified the production build (`npm run build`).
- **One thing AI got wrong / required changing**: Initial dependency installation hit a peer-dependency conflict between `vitest@5` and `@types/node@20` (and `create-next-app` rejected the capitalized folder name `Globeia` for `package.json#name`). Adjusted to `vitest@^3` and named the package `papertrail` so installation and test execution run cleanly.

---

## What Remains Unfinished & Future Improvements

- **Unfinished**: Authentication/RBAC for internal operations staff (currently uses a default `'Operations Lead'` actor name) and public holiday calendars per jurisdiction.
- **Future Improvements**:
  - Separate "Actionable Internal Work" vs. "Waiting on External Agency" weights in the priority queue.
  - Configurable regional holiday calendars in working-day calculations.
  - Automated email notifications to customers when orders move to `ISSUED`, `DELIVERED`, or `ON_HOLD`.
  - Role-based login for operations staff so `changedBy` reflects the authenticated user.

---

## Approximate Development Time

~3.5 hours (schema & domain logic, API routes & validation, operations dashboard, customer tracking portal, priority queue, automated tests, and documentation).
