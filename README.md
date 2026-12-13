# EU withdrawal button + returns portal

A returns portal for Shopify-style merchants with two audiences:

- **Shoppers** look up an order (no login), withdraw from the contract through a two-step online withdrawal function, and track the withdrawal and the return.
- **Merchant operations** turn withdrawals into returns (mocked carrier label), move returns through receipt, refund or rejection, and audit every status change.

Next.js (App Router) · TypeScript strict, no `any` · PostgreSQL + Prisma migrations · Tailwind · zod · Resend (console in dev) · Vitest · Playwright.

## Run it

Prerequisites: Node 22+, Docker (for PostgreSQL).

```bash
npm install
npm run local
```

`npm run local` creates `.env` with freshly generated secrets (git-ignored), starts PostgreSQL via Docker Compose (host port 55432), applies the migrations, seeds demo data if the database is empty and starts the app:

| What | Where |
| --- | --- |
| Shopper portal | http://localhost:3000 (try order `#1001` with `anna.schmidt@example.com`) |
| Merchant ops | http://localhost:3000/ops (no login: this is a demo) |
| Emails | printed to the terminal; with `RESEND_API_KEY` set they are really sent |

Seed dates are relative to the moment you seed. On another day run `npm run db:seed` to reset the data (this wipes the database).

Other commands:

```bash
npm run typecheck      # tsc --noEmit
npm run lint           # eslint
npm test               # Vitest: unit + database integration tests (needs `npm run db:up`)
npm run test:e2e       # Playwright (own database + own dev server on :3101)
npm run screenshots    # regenerates docs/screenshots
```

Tests use their own databases (`returns_test`, `returns_e2e`) on the same container, so they never touch your demo data.

## Screenshots

| | |
| --- | --- |
| ![Lookup](docs/screenshots/01-lookup.png) **1. Lookup**, no login | ![Eligibility](docs/screenshots/02-order-eligibility.png) **2. Per-item eligibility with the reason** |
| ![Statement](docs/screenshots/03-withdraw-statement.png) **3. "Withdraw from contract here"**: name, order, items, quantities, email, optional reason | ![Confirm](docs/screenshots/04-confirm-withdrawal.png) **4. "Confirm withdrawal"** |
| ![Status](docs/screenshots/05-status-submitted.png) **5. Date and time on screen, status and history** | ![Audit](docs/screenshots/07-audit-log.png) **7. Audit log**, filterable by order |

![Ops queue](docs/screenshots/06-ops-queue.png)
**6. Ops queue**: submission date, items (final-sale flag and note), reason, statuses, rejection reason, refund deadline, actions.

## The legal requirement

Article 11a was inserted into the Consumer Rights Directive 2011/83/EU by **Directive (EU) 2023/2673, Art. 1(3)**. I read the official text on EUR-Lex (OJ L, 28.11.2023) rather than relying on the 8returns blog post (which is a vendor summary and says it is not legal advice). The blog's description of Art. 11a matches the Directive; where the blog is silent (period, refund, exceptions) I used Directive 2011/83/EU itself.

For distance contracts concluded **by means of an online interface**, the trader must let the consumer withdraw through a **withdrawal function**:

1. Labelled "withdraw from contract here" (or an unambiguous equivalent), easily legible, **continuously available throughout the withdrawal period**, prominently displayed and easily accessible (11a(1)).
2. The online withdrawal statement lets the consumer easily provide or confirm: **name**, **details identifying the contract**, and the **electronic means** for the confirmation (11a(2)).
3. A **confirmation function**, labelled only "confirm withdrawal" or an unambiguous equivalent, submits it (11a(3)).
4. After that, **without undue delay**, the trader sends an **acknowledgement of receipt on a durable medium** including the **content and the date and time of submission** (11a(4)).
5. The consumer has withdrawn in time if the statement was **submitted** before the period expired (11a(5)).

The Member States apply their national implementing measures **from 19 June 2026** (Art. 2(1) of 2023/2673). Other rules used, from Directive 2011/83/EU: 14-day period without giving a reason (Art. 9(1)); for several goods in one order delivered separately it runs from receipt of the **last** good (9(2)(b)(i)); refund within **14 days** of being informed, which may be withheld until the goods are back or proof of dispatch is supplied, whichever is earlier (13(1), 13(3)); exceptions for goods made to the consumer's specifications or clearly personalised (16(c)) and for digital content not on a tangible medium once performance began with the consumer's prior express consent and acknowledgement that the right is lost (16(m)); periods are calendar days and Regulation (EEC, Euratom) No 1182/71 applies to their calculation (recital 41).

**Where the brief differs from the law** (the law wins; implemented as the brief says unless noted):

- *Start of the period.* The brief says 14 days after delivery of the last item. For goods that is Art. 9(2)(b)(i). For **digital content not on a tangible medium and for services** the period instead starts at **conclusion of the contract** (Art. 9(2)(a), (c)). The model has one `delivered_at` per item, so for such items the merchant must record the order time as `delivered_at` (the seed does). The code does not special-case them.
- *Extended period.* If the trader never gave the required withdrawal information, the period runs up to 12 months longer (Art. 10). Not modelled (see Known gaps).
- *"Public holiday"* is a national notion; see judgement calls.

## Withdrawal vs. return

- A **withdrawal** is the consumer's legal declaration. It is created at the moment they press "Confirm withdrawal", timestamped, and only ever moves `submitted → confirmation_sent`. It does not depend on logistics, on email delivery, or on the goods.
- A **return** is the merchant's logistics and money process for that declaration: `return_created → received → refunded`, or `rejected` with a mandatory reason. **Rejecting a return does not erase the withdrawal**: the withdrawal stays, its quantities stay withdrawn, and the shopper still sees it.
- They are separate tables with separate state machines. Ops create a return from a withdrawal; nothing in the shopper flow requires one.

## Design notes

- **Domain core** (`src/domain`) is pure TypeScript with no I/O: time-zone date maths, holiday calendar, window, per-item eligibility, return state machine, zod schemas. **Services** (`src/server`) take their dependencies (`db`, `now`, `email`, `recordEvent`, calendar, time zone) as arguments so tests and the seed script can drive time and failures.
- **Declaration first, email second.** `submitWithdrawal` commits the withdrawal, its items and the first `status_event` in one transaction, *then* sends the email. If sending fails the error is stored in `confirmation_error`, logged, the status stays `submitted`, and a retry is offered to the shopper (status page) and to ops. A retried email carries the original submission time.
- **No double withdrawal.** The order row is locked (`SELECT … FOR UPDATE`) while the quantities are re-checked, so two concurrent submissions cannot both succeed. A repeat attempt creates nothing and redirects to the existing withdrawal.
- **Every transition writes a `status_event` in the same transaction.** Tested by making the event write fail and checking the state change rolled back.
- **Database guards:** positive quantities, and a `CHECK` that a rejected return has a non-blank reason.
- **No login for shoppers.** Order number + email must both match; the error is identical for an unknown order and a wrong email. Success sets a signed, httpOnly, 30-minute cookie that pins the session to that one order. Lookups are rate-limited per client IP (10 per minute, configurable).
- **Ops** (`/ops/**`) has no authentication, on purpose: this is a demo with made-up data. Every ops action is recorded in the audit log as the single actor `ops:demo`. A real deployment needs per-user login in front of `/ops` and real actor names.
- **Time.** Stored as UTC (`timestamptz`). Shown in the viewer's locale and time zone in the browser (the server render and first client render use UTC, so hydration always matches). The browser's locale and IANA time zone are sent with the withdrawal and stored (`withdrawals.locale`, `withdrawals.time_zone`) so the acknowledgement email shows the timestamp in the shopper's own zone plus UTC.
- **Differences from the data model in the brief** (all additive): `withdrawals.locale`, `withdrawals.time_zone`, and `status_events.order_id` (denormalised so the audit log can filter by order). `channel` and `reason_code` are Postgres enums.

## Judgement calls

- **Holiday calendar** (`src/domain/holidays.ts`): 1 Jan, Good Friday, Easter Monday, 1 May, Ascension Day, Whit Monday, 25 Dec, 26 Dec, plus weekends. These are public holidays in most Member States but not all (Good Friday is not a holiday in e.g. France mainland, Ascension is not in some countries) and it omits national days. It leans towards the consumer (a slightly longer window). Order data has no consumer country, so there is one calendar; the `HolidayCalendar` interface lets you plug in a per-country one.
- **Time zone of the 14th day** is `WINDOW_TIME_ZONE` (default `Europe/Brussels`). The delivery day is the calendar day in that zone, and the period ends at the local midnight after the last day. DST is handled.
- **Day counting** follows Regulation 1182/71: the delivery day is not counted, so delivery on day D ends on D+14; if that is a weekend or holiday it moves to the next working day (cascading, e.g. Good Friday → Easter Monday → Tuesday).
- **Window starts only when every item is delivered.** If any item is undelivered, withdrawal is allowed and no deadline is shown. The window is per order (last delivery), applied to every item.
- **Refund deadline** is exactly 14 days after the submission instant. I did not apply weekend roll-over to it (the earlier date is the safe one for the merchant).
- **Rejection** is allowed from `return_created` and from `received` (e.g. goods inspected on arrival); `refunded` and `rejected` are terminal. A rejected return does not give quantities back.
- **One return per withdrawal.** A partial withdrawal followed by a second one is two withdrawals, hence two returns.
- **Final sale** is shown to ops as a flag and note and is not shown to the shopper as a restriction.
- **Digital items without all three records are withdrawable** and the portal says nothing special; ops see a "Digital" badge.
- **Cancelled orders** are not withdrawable (nothing to withdraw from).
- **Order number** `1001` and `#1001` are the same order.
- **Reason** is an optional enum (`reason_code`); there is no free text field, to keep it clearly optional and non-blocking.
- **Return label** is a mock carrier: a deterministic tracking code and a printable page at `/label/:id`, visible to the shopper who owns the order and to ops.
- **Dev aids** (disabled in production): `GET /api/dev/outbox` lists emails the console transport "sent"; `POST /api/dev/email-outage` simulates a provider outage. The e2e tests use both.

## Rules and where they are tested

Vitest: `tests/unit` (pure rules) and `tests/integration` (real PostgreSQL). Playwright: `e2e`.

| Rule | Tests |
| --- | --- |
| Window ends 14 days after delivery of the last item | `unit/window` (single, multi-item, UTC vs local day, winter) · `e2e/lookup` |
| Weekend / public-holiday extension | `unit/window` (Sat, Sun, Easter Monday, Good Friday chain, 1 May, Christmas, DST) · `integration/withdrawals` · `e2e/lookup` |
| Withdrawal before delivery allowed | `unit/window`, `unit/eligibility` · `integration/withdrawals` · `e2e/withdrawal` |
| Timeliness judged by submission time | `unit/window` (last second in, next instant out) · `integration/withdrawals` |
| Personalised excluded | `unit/eligibility` · `integration` · `e2e/lookup`, `e2e/withdrawal` |
| Digital excluded only with consent + acknowledgement + supply start | `unit/eligibility` (all 8 combinations) · `integration` · `e2e/lookup` |
| Final sale alone never removes the right; flag + note to ops | `unit/eligibility` · `integration` · `e2e/lookup`, `e2e/ops` |
| Reason never required | `unit/eligibility` (schema) · `integration` · `e2e/withdrawal` |
| Partial withdrawals; a quantity cannot be withdrawn twice; repeat shows existing | `unit/eligibility` · `integration` (incl. concurrency and after a rejected return) · `e2e/withdrawal` |
| Declaration saved before email; failure keeps the withdrawal, is logged, retry available | `integration/withdrawals` · `e2e/withdrawal`, `e2e/ops` |
| Withdrawal status `submitted → confirmation_sent` | `integration/withdrawals` · `e2e` |
| Return `return_created → received → refunded` or `rejected` with mandatory reason; forward only; rejection keeps the withdrawal | `unit/return-status` · `integration/returns` (incl. DB constraint) · `e2e/ops` |
| Refund deadline shown to ops with the caveat | `unit/window` · `e2e/ops` |
| Every transition writes a `status_event` in the same transaction | `integration` (event failure rolls the change back) · `e2e/ops` audit |
| Lookup is rate-limited, reveals nothing about which orders exist | `unit/infra` · `e2e/lookup` |
| Acknowledgement email contains the full declaration and timestamp (shopper zone + UTC) | `unit/infra` · `e2e/withdrawal` |

## Known gaps

- **Extended withdrawal period (Art. 10).** If the trader did not provide the information on the right of withdrawal, the period lasts up to 12 months longer. The data model records no such information, so the portal can never extend. Needs a per-order "information provided at" field.
- **Digital content and services start the period at conclusion of the contract** (Art. 9(2)(a), (c)), not at delivery. Handled only by data convention (see above). Services and mixed digital/physical baskets deserve explicit modelling.
- **Per-country public holidays** (one EU-wide calendar is used) and national implementing laws, which may add rules.
- **Placement and availability.** Art. 11a requires the function to be prominently displayed on the *online interface* and continuously available during the period; Art. 6(1)(h) requires telling consumers it exists and where. This app is the function; linking it from the shop, the order confirmation and the terms is up to the merchant, and uptime is up to the deployment.
- **Email durability.** The email is sent right after commit, inside the request. If the process dies between commit and send there is no error row and no automatic retry: the withdrawal sits in `submitted` and shows in the ops queue with "Retry email". A transactional outbox plus a worker is the proper fix. A crash after a successful send but before the status update would send a second email on retry.
- **Rate limiting** is in-memory per process and per IP (trusting `X-Forwarded-For`); behind several instances it needs a shared store and a trusted proxy.
- **Ops has no authentication** (deliberate, for the demo): anyone with the URL can use `/ops`, and all ops actions are logged as `ops:demo`.
- **Not real integrations:** no Shopify API (data is Shopify-*shaped* and seeded), the carrier is mocked, "refunded" is a status only (no payment call).
- **UI is English only** (dates and times are localised). No accessibility audit beyond labels and roles.
- **e2e runs against `next dev` in Chromium only**, not a production build.
- **Seed dates go stale** by design (relative to seed time); re-seed with `npm run db:seed`.

## Layout

```
prisma/            schema, migrations, seed (uses the real services with a back-dated clock)
src/domain/        pure rules: dates, holidays, window, eligibility, return status, schemas
src/server/        services (withdrawals, returns), email, session, rate limit, ops auth
src/app/           shopper pages (/, /order, /withdraw, /status), /ops, /label, dev API
tests/             Vitest unit + integration
e2e/               Playwright specs and screenshot script
scripts/local.mjs  the one-command runner
```

## Running on Neon

`neon.ts` declares the Postgres service; `neon init` / `neon env pull` write `DATABASE_URL` (pooled, used by the app) and `DATABASE_URL_UNPOOLED` (direct, used by `prisma migrate` via `directUrl`) into `.env`. Then `npm run db:migrate && npm run db:seed`. The driver stays Prisma (Neon's guidance is to keep the established ORM); the app is a long-running Node server, so the pooled URL is right for queries. Tests and e2e always use the local Docker databases, never Neon.
