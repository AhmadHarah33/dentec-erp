# CLAUDE.md

Dentec ERP — Next.js 15 App Router, TypeScript, Tailwind v4. Arabic-first RTL,
set in IBM Plex Sans Arabic with Inter, white surfaces, navy accent from the logo.

## Before writing code

Read `CONVENTIONS.md`. It is binding and covers the component kit, data
helpers, i18n rules and visual rules. Do not re-derive them.

## Commands

```bash
npm run dev            # localhost:3000
npm run build
npx tsc --noEmit       # must be silent before you call anything done
```

## Non-negotiables

- **Every user-visible string goes through `t()`.** Keys live in
  `src/lib/i18n/ar.ts`. Reuse existing keys; a new key goes in `ar.ts`,
  `tr.ts` and `en.ts` (the last two are typed complete, so a missing key fails the build).
- **Every number renders inside `<Num>`** — tabular figures + LTR isolation, or
  digits misalign in RTL tables.
- **Logical CSS only**: `ms-/me-`, `ps-/pe-`, `start-/end-`, `text-start/end`.
  Never `ml-`, `pr-`, `left-`, `text-left`.
- **Elevation is two faint steps only**: `shadow-card`, `shadow-pop`,
  `shadow-modal`. Everything else separates with 1px hairlines and whitespace.
- **`text-brand` (`#1b2350`) is the logo navy and belongs to the wordmark
  only. `accent` (`#27388c`, the logo navy lifted) is the working colour** —
  filled buttons, active nav, links, chart data.
- **A status never picks its own colour.** Map it to a `Tone` in
  `src/lib/labels.ts` and let the `Badge` render it.
- **Never use a bare `<input type="date">`** — use `DateInput`; the native
  one paints in the OS locale (`mm/dd/yyyy` on English Windows).
- **Do not hardcode type sizes.** The scale lives in the `@theme` block of
  `globals.css`; `text-xs` is 14px body, `text-2xs` is 12px meta.
- **Never pass a function from a server page to a client component.** Pass
  `currency` and `locale` strings and format inside the client.

## Design & Polish Rules

- Workflow: Framesmith wireframe -> `canvas_evaluate` -> React/Next.js + Tailwind -> Playwright screenshot check.
- Icons: Always fetch via Hugeicons MCP. Never hand-draw inline SVGs.
- Components: Keep the app's own forms, dialogs, dropdowns, and tables (`src/components/ui`, see `CONVENTIONS.md`). Use shadcn/ui primitives only for new pieces the kit does not have, styled with the app's tokens.
- States: Always implement loading skeletons, empty states, and error states for data views.
- RTL/LTR: Ensure logical Tailwind properties (`ps-`, `pe-`, `ms-`, `me-`, `text-start`) so Arabic and English/Turkish render symmetrically.

## Architecture facts that are easy to get wrong

- **Stock is an append-only ledger.** `stockMoves` is never mutated or deleted;
  on-hand is always derived by summing it. Corrections are opposing moves.
- **All storage goes through `src/lib/data/repository.ts`.** Never query
  Postgres from a page or action. The store (`store.ts`) is Postgres in the
  private `erp` schema; `schema-map.ts` maps every field of `types.ts` to a
  column — **a new field must be added there and in a migration**, or it is
  silently not stored. Schema changes are new files in `supabase/migrations/`,
  never edits to applied ones.
- **The stock ledger is append-only in the database too**: a trigger rejects
  UPDATE/DELETE on `erp.stock_moves`. A mutation that edits a move fails.
- **Store state lives on `globalThis`** (`src/lib/data/store.ts`). Next bundles
  server components and server actions separately, so a module-level `let`
  gives you two caches and stale renders. Do not "simplify" this back.
- **All money math lives in `src/lib/money.ts`.** Document discounts are spread
  across lines before tax, because lines carry different VAT rates.
- Server actions return `Result<T>`, never throw for expected failures.
- Dynamic route params are a Promise: `const { id } = await params;`

- **A row opens a drawer, not a page.** Lists pass `onRowClick` to
  `DataTable`; the drawer is read-only and its footer links to the full page.
  Editing navigates. See `src/components/ui/drawer.tsx`. **Repair cards,
  customers and suppliers are the exception:** they open in a floating `RecordWindow`
  and every value is edited there.
- **The owner shapes the repair card.** Its fields, order, names and stage names
  come from `settings.jobCard` through `src/lib/job-template.ts`; never assume a
  field is shown. Values of the owner's own fields live in `serviceJobs.custom`.
- **The button colour is a setting** (`settings.accent`, `src/lib/theme.ts`). Use
  the `accent` tokens for buttons, links and charts, and `info` for a navy state:
  a state must not change colour with the buttons.
- **Navigation holds nine destinations** (`src/lib/nav.ts`): a sidebar on a
  desktop, a bottom bar on a phone. Configuration goes under `/settings` as a
  tab; a second view of the same data is a tab on its page.
- **Roles are enforced on the server** (see Scope boundaries below). The old
  cookie-based view role is retired.
- **The bell says what happened, the dashboard how things stand.** The bell is read
  from the audit log (`src/lib/bell.ts`); see CONVENTIONS.md for it, the cash box,
  document pieces and settings sections.
- **`today()` is Syria's day.** Never take a date from `toISOString()`.
- **Service jobs are a board, not a table.** Cards must support both drag and
  an explicit move menu — touch has no drag.

## Scope boundaries

The ERP authenticates its own users (`src/lib/auth/`): scrypt passwords,
hashed session cookies, invitation and reset links, roles enforced server-side
through `src/lib/permissions.ts`. Every server action calls `guard()`; every
page calls `requireAccess()`. Cost, margin and stock value are stripped on the
server for roles that may not see them (`seesCost` / `withoutCost`).

- Server actions read only named, validated fields (`src/lib/inputs.ts`) —
  never spread the browser's object into a row — and run their state checks
  inside the `transaction()` that writes.
- Sign-in and "forgot password" are rate-limited per client in Postgres
  (`src/lib/auth/limits.ts`); there is deliberately no per-account lockout.
