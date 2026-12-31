# Dentec ERP — conventions

Read this before writing any page. Match it exactly; consistency is the point.

## Structure

- Server page at `src/app/(app)/<route>/page.tsx` loads data and passes plain
  serialisable props to a client component in the same folder,
  `<route>-client.tsx`. **Never pass a function from a server page to a client
  component** — it throws at runtime. Pass `currency` and `locale` strings and
  format inside the client.
- Mutations live in `src/app/actions/*.ts` and already exist. Do not write new
  ones. They return `Result<T>` = `{ok:true,data} | {ok:false,errorKey,detail?}`.
- Dynamic route params are a Promise: `{ params }: { params: Promise<{id:string}> }`,
  then `const { id } = await params;`.

## Data access

```ts
import { snapshot } from "@/lib/data/repository";   // whole DB, server only
import { getI18n } from "@/lib/i18n/server";        // { locale, t }
const { locale, t } = await getI18n();
const db = await snapshot();
```

`db` has: settings, users, categories, items, warehouses, stockMoves,
customers, suppliers, salesInvoices, purchaseOrders, payments, expenses,
serviceJobs. See `src/lib/data/types.ts`.

## Helpers — use these, do not reimplement

- `src/lib/money.ts` — `computeTotals(lines, discountKind, discountValue)`,
  `formatMoney(n, currency, locale)`, `formatNumber`, `round2`, `toBase(amount, fxRate)`,
  `rateFor(settings, code)`
- `src/lib/dates.ts` — `formatDate`, `formatMonth`, `formatDateTime`, `today()`,
  `addDays`, `lastMonths`, `isInMonth`, `daysOverdue`
- `src/lib/queries.ts` — `invoiceTotalBase`, `purchaseTotalBase`, `paymentBase`,
  `expenseBase`, `invoiceOutstanding`, `customerBalance`, `supplierBalance`,
  `agingByCustomer`, `salesByMonth`, `salesByItem`, `salesByCustomer`, `isLive`
- `src/lib/stock.ts` — `buildStockIndex(db.stockMoves)` once, then
  `onHand(index, itemId, warehouseId?)`, `lowStock`, `stockValue`, `stockHealth`
- `src/lib/labels.ts` — `localName(record, locale)` for anything with
  nameAr/nameTr, `categoryPath`, plus `INVOICE_TONE`/`PURCHASE_TONE`/`SERVICE_TONE`/
  `MOVE_TONE` and `invoiceKey`/`purchaseKey`/`serviceKey`/`moveKey` for badges,
  and the enum arrays (`INVOICE_STATUSES`, `EXPENSE_CATEGORIES`, `UNITS`, …)

## UI kit — use these, do not invent components

`@/components/ui/primitives` — `Button` (variant primary|default|ghost|danger,
size sm|md), `LinkButton`, `Input`, `NumberInput`, `Select`, `Textarea`, `Field`
(label/hint/required), `Badge` (tone neutral|accent|progress|success|danger|warn|muted), `Dot`,
`Avatar` (a tinted initial: square for companies, round for a `person`), `Card`,
`CardHeader`, `Num`. `LinkButton` is a Next `Link`.

`@/components/ui/page` — `PageHeader` (title/subtitle/badge/back/actions), `StatTile`
(label/value/meta/delta/tone/chip/href), `ListCard` + `ListRow`, `EmptyState`,
`DetailRow`, `SectionTitle`, `Toolbar`.
**A list opens with a sentence, not a row of tiles.** The subtitle says how
things stand ("owed to us … · 2 invoices late") and the part that needs work is
a `LeadAction`, which filters the list to exactly those rows. Tiles are for
accounting, reports and a single customer or supplier.
A `StatTile` is a soft grey block: label, figure, verdict. The figure is always
ink; when it can be judged, pass a `tone` and a `chip` (a status dot).

`@/components/ui/list-toolbar` — `ListToolbar` (search, a filter button that
reveals the filters, extra, one primary action), `LeadAction`, `IconButton`.
`DataTable` draws its own; use it directly only on a screen with no table.

`@/components/ui/dashboard` — the home page's parts: `HomeSection`,
`QuickAction`, `WaitingRow`, `FigureRow`, `PeriodToggle`, `RankedList`.
Its icon tiles are one quiet grey: colour there is kept for what needs attention.
The owner's home is different: `manager-home.tsx` with the panels of
`@/components/app/manager-dashboard` (ported from Dashboardblocks, MIT). Its
figures come from `src/lib/manager.ts`. The accountant's is `accountant-home.tsx`,
built the same way on `src/lib/accountant.ts`; the technician's is
`technician-home.tsx` on `src/lib/technician.ts`, and sends no price to the
browser; sales has `sales-home.tsx` on `src/lib/sales.ts`, with prices but never
cost. They show how things stand; something that happened belongs in a notification, not there.

`@/components/ui/date-input` — `DateInput` (value/onChange as ISO strings,
`placeholder`, `clearable` for filters). **Never use a bare `type="date"`:** it
paints in the OS locale, so an Arabic form shows `mm/dd/yyyy` on English
Windows.

`@/components/ui/toast` — `useToast()` → `toast(t("msg.saved"))` after a
mutation whose result the screen does not already show (a dialog that closed,
a row that vanished). Errors that block a task stay inline beside the form.

Every route under `(app)` inherits `loading.tsx` (a skeleton),
`error.tsx` (retry, shell kept) and `not-found.tsx`; `src/app/not-found.tsx`
covers addresses outside every route.

`@/components/ui/table` — `DataTable<T>` with `Column<T>` =
`{key, header, align?, sort?, search?, render, width?, tertiary?, phone?, phoneRender?}`.
`selectedKey` marks the row whose record is open. **Pass it with every
`onRowClick` that opens a drawer:** from 1280px the drawer docks beside the list
and arrow keys step through the rows, wherever the focus is. Columns hide by the width of the table
itself, not the window. Figures (`align: "end"`) keep to the right in both
directions so decimals line up.
**On a phone it is a list, not a table.** The column without a `width` is the
row's title. Of the others, mark at most two or three `phone: "meta"` (the line
under the title), one `"tag"` and one `"value"` (the figure at the end); the
rest live in the drawer. `tertiary` hides a column when the table is narrower than 56rem.
Props: `rows, columns, rowKey, onRowClick?, groups?, groupOf?, folded?,
filters?, filtersActive?, extra?, action?, emptyTitle?, emptyAction?, pageSize?,
searchable?`. `groups` splits the rows by state, most urgent first. Set
`filtersActive` whenever a filter is on, so the closed filter button shows it.
There is deliberately no `href`: rows open a drawer, never a page.

`@/components/ui/modal` — `Modal` (open/onClose/title/description/footer/width),
`Confirm`.

`@/components/ui/drawer` — `Drawer` + `DrawerSection`. **Drawer to look, page
to edit.** A list row opens a read-only drawer over the list (`onRowClick` on
`DataTable`, not `href`), so filters and scroll position survive a look-up;
editing is the one thing that navigates. An unpaid invoice's drawer has "record
payment" at its foot and the full page as an icon (`tools`). Side panel from `sm` up, bottom sheet
below it. Do not put form fields in a drawer.

`@/components/ui/record-window` — `RecordWindow`: a floating window for a record
that is edited value by value in place (repair cards, customers, suppliers), where each value saves
itself and there is no Save button; a new record has one Create button. A sheet on
a phone. Its lines come from `@/components/app/record-fields` (`Property`, `Section`,
`TextSection`).

`@/components/ui/picker` — `Picker`: a searchable menu that opens on the value
itself (Radix Popover + cmdk). On a touch screen it is the phone's own list, up to 40
rows; give an option `plain` when its text needs more than the label. For editing a property in place; forms keep
`Select`. `@/components/ui/inline-edit` — `InlineText` (saves after a pause, on
blur and on unmount) and `InlineNumber`.

`@/components/ui/tabs` — `PageTabs`, for sibling pages that belong to one
subject. Tabs are real links with their own URLs; the sets are declared once in
`src/lib/tabs.ts` (`STOCK_TABS`, `PURCHASING_TABS`, `SETTINGS_TABS`).

`@/components/ui/charts` — `LineChart`/`BarList` take `points: {label,value,meta?}[]`
plus `currency` and `locale` (NOT a format function), `StackBar`. `LineChart`
draws its own value axis, so give it room; its dots and tooltip are HTML over a
stretched SVG, because a circle inside `preserveAspectRatio="none"` is an
ellipse.

`@/components/ui/icons` — Hugeicons, the free stroke rounded set, stroke 1.5, each
named by its meaning. Need another? Look its name up in the package; do not draw one.
Icons are components, so render them (`icon={<IconTag />}`) before passing them
to a client component.

`src/lib/use-open-from-url.ts` — `useOpenFromUrl("expense", open)` opens a form
when the page is reached with `?new=expense`, then clears the address.

## Quotes

A quote (`src/lib/quotes.ts`, `src/app/actions/quotes.ts`) is its own record,
never an invoice with a status: it moves no stock and counts in no sales or
debt figure. "Expired" is worked out from `validUntil`, never stored. Turning it
into an invoice makes a **draft** and closes the quote; deleting that draft
opens it again.

## Navigation and roles

Nine destinations, declared once in `src/lib/nav.ts` and filtered by role.
Products, spare parts, categories and the ledger are tabs of stock; suppliers
are a tab of purchases; quotes are a tab of sales; anything changed a few times a year is a tab of
settings. A phone shows the four that matter most to the role in a bottom bar
(`phoneNavFor`) and the rest behind its menu button. The wordmark sits at the
physical left in every language.

Roles are real permissions, enforced on the server. The table is
`src/lib/permissions.ts`; every server action calls `guard()` and every page
calls `requireAccess()`.

## Motion

Two durations and one curve, declared in the `@theme` block: `--dur-swift`
(160ms, something answering a click) and `--dur-glide` (260ms, something
travelling across the screen), on `--ease-settle`, which decelerates only —
nothing in this app overshoots or bounces.

Use the utilities, do not hand-roll a keyframe: `anim-fade` (backdrops),
`anim-pop` (menus and popovers), `anim-rise` (dialogs), `anim-sheet` (a phone
bottom sheet), `anim-slide-start` / `anim-slide-end` (panels pinned to an
edge). The slide direction is resolved from `--from-start` / `--from-end` on
the root, because "start" is a different physical direction in Arabic — and
because a `[dir="rtl"] .anim-slide-end` override would silently miss the
responsive form, whose class is literally named `sm:anim-slide-end`.

`prefers-reduced-motion: reduce` collapses every animation and transition to
0.01ms globally. Nothing disappears, it just stops travelling.

Animations are enter-only. Closing is immediate, because an exit transition
needs the element to outlive its own state and none of these dialogs are worth
that machinery.

In Tailwind v4 `rotate-45` compiles to the standalone `rotate` property, not
`transform` — a transition that lists only `transform` will snap.

## Two layout traps this app has already hit

**`backdrop-filter` captures `position: fixed`.** The top bar uses
`backdrop-blur`, which makes it the containing block for every fixed
descendant. A dialog rendered inside it resolves `fixed inset-0` against the
64px header, not the viewport. Anything fixed that lives in the header must be
portalled to `<body>` — see `MobileNav`.

**A grid or flex item will not shrink below its content.** `min-width: auto` is
the default, so an `overflow-x-auto` wrapper inside a grid item does nothing:
the item grows instead, and on a phone that widens the whole page. `Card` and
the `DataTable` shell carry `min-w-0`; any new grid or flex wrapper around wide
content needs it too. `main` also carries `overflow-x-clip` as a backstop.
A responsive grid needs an explicit base column: `grid grid-cols-1
lg:grid-cols-3`, never `grid lg:grid-cols-3` — without it the phone layout is
one implicit `auto` column, which grows to fit a wide table no matter what
`min-w-0` its children carry.

**A logical margin on `<Num>` lands on the wrong side.** `.num` is `direction:
ltr`, and logical properties resolve against an element's *own* direction, so
`ms-2` on a Num is a left margin even in Arabic. Put the margin on a wrapper
(`<span className="ms-2"><Num>…</Num></span>`) or use `gap` on the parent.

**Latin text inside Arabic layout gets an inline isolate.** A name like
"Siger Medical Co." in an RTL cell renders as ".Siger Medical Co" — the bidi
algorithm moves trailing punctuation to the Arabic side. `DataTable` cells,
`DetailRow` values and queue-row titles wrap their content in
`<span className="[unicode-bidi:plaintext]">`. It must be an *inline* wrapper:
`plaintext` on a block or a `<td>` also flips the alignment, pushing Latin
names to the left edge of an Arabic column (measured, not assumed).

**Identifier inputs are LTR.** Phone (`type="tel"`), email, SKU, tax ID and
serial fields carry `dir="ltr"` (tel/email get it from CSS); a base rule
right-aligns them inside an Arabic form. Do not add `text-start` — it would
left-align them away from their labels.

## The service board

`@/components/app/service-board` renders jobs as columns by stage. Cards are
draggable on a pointer device and every card also carries an explicit move
menu, because touch has no drag — any board you add needs both. Clicking a card
opens `JobDetails` in a floating window; the same component is the full page
(`/service/[id]`) and a new card. Save through `useJobs().save(id, patch)`,
which calls `updateJob` with **only the changed fields**, never the whole job,
so two people can edit one card. Newest arrival
sits on top of a column: `jobArrivals()` reads when each job last changed stage
from the audit log, so a moved card is on top for everyone. `delivered` is
not a column: a column that only grows is a column nobody reads.

Two workflows live in `src/app/actions/service-workflow.ts`:

- `invoiceJob` — a draft invoice from a job's parts and labour. Parts already
  **consumed** become description-only lines (`itemId: null`), because
  `issueInvoice` deducts every line that carries an itemId and the unit already
  left through a `service` move. Unconsumed parts keep their itemId.
- `orderShortage` — draft purchase orders for what a job is missing, one per
  supplier, each carrying `serviceJobId` back to the job. The supplier is
  inferred from purchase history, which is why the order is a draft.

`src/lib/service.ts` derives shortages (`jobShortages`); `src/lib/service-context.ts`
gathers what a card needs for either page.
Consumed parts never count as a shortage — they are already out of stock.

## Client component shape

```tsx
"use client";
import { useT } from "@/lib/i18n/context";
const t = useT();
const [pending, startTransition] = useTransition();
startTransition(async () => {
  const result = await someAction(...);
  if (result.ok) setOpen(false);
  else setError(t(result.errorKey as MessageKey));
});
```
`MessageKey` comes from `@/lib/i18n`.

## Text and i18n

**Every user-visible string goes through `t("some.key")`.** Never hardcode Arabic
or English in a component. Keys live in `src/lib/i18n/ar.ts` — read it first and
reuse existing keys. If you genuinely need a new key, add it to `ar.ts`, `tr.ts`
**and** `en.ts`: the last two are typed as a complete `Record<MessageKey,…>`,
so a key missing there is a compile error. Test `locale === "ar"` for Arabic rules,
never `=== "tr"` for "not Arabic". Digits in strings are Latin (`12
شهراً`, not `١٢`), matching every figure the app renders.

## Visual rules — non-negotiable

- **Typeface is Inter for Latin and digits, IBM Plex Sans Arabic for Arabic**,
  loaded in `src/app/layout.tsx`. Never set a font family in a component.
- **Type scale.** The utility names are historical; the sizes below are the
  contract, and they are defined once in the `@theme` block of `globals.css`.
  Change them there, never at a call site.
  | Utility | Size | Use |
  |---|---|---|
  | `text-2xs` | 12px | labels, badges, meta, table headers |
  | `text-xs` | 14px | body text and every table cell |
  | `text-sm` | 16px | card titles, sheet titles |
  | `text-base` | 15px | document totals, home figures |
  | `text-xl` | 18px | the lead card on the home page |
  | `text-lg` | 24px | the page title, once per page |
- **Controls are drawn at 36px and pressed at 44px** (`hit h-9`): `hit` widens the
  press area for a finger. Older `h-11 md:h-10` controls are being moved over.
  A value in a record window is 40px on a phone and 32px from `md` up.
- **A phone turned sideways** has its own variant, `sideways:`. The top bar hides, the
  bottom bar is thin, and controls share a line, so records still show.
- Form text is 16px on a phone, or iOS zooms the page when a field is focused.
- **A form reads top down and never leaves the screen.** `Select` draws its own
  chevron; `className` sizes its wrapper. On a phone the total follows the lines
  and the notes come last. Grids of fields use `auto-fit` columns, so enlarged
  text drops to fewer columns.
- **A control stands above everything it changes.** The month on Payments and
  Expenses rules the totals and the list, so it sits above both; a filter that
  only narrows the list stays in the list's toolbar.
- **A kind is a word, a status is a badge.** "Expense", "bank transfer" or a role
  is muted text; colour is kept for what needs a look.
- **No list of names to swipe on a phone when there are more than five.** The
  settings open from one button that lists them all.
- **A page of one record is flat.** `Card` has a hairline and no shadow, and its
  header has no line under it. Documents in such a card are `RecordRows`, never a
  table; an account is `LedgerCard`. No table on a phone may need sideways
  scrolling to reach its amounts. A stock count gets a dot only when it is low or
  gone (`StockCount`). List rows carry no letter tile.
- **Elevation is two steps and faint.** `shadow-card` for cards you pick up
  (board cards; the home page's cards have a line and no shadow); `shadow-pop` for tooltips and popovers;
  `shadow-modal` for dialogs and the mobile drawer. Nothing else has a shadow,
  and hairline borders still carry most of the separation.
- Radius: `rounded-lg` (8px) cards and tiles, `rounded-btn` (10px) buttons, search
  boxes and menu rows, `rounded-sm` (6px) fields and in-place values,
  `rounded-xs` (4px) badges, `rounded-t-sheet` (16px) phone sheets. No pills.
- **Two brand colours, both the same navy off the logo, and they do different
  jobs.** `text-brand` (`#1b2350`, straight off the logo) is the wordmark and
  nothing else. `accent` (`#27388c`, the logo navy lifted so it
  reads as a button) is the voice: filled buttons, active navigation, links and chart data.
  `accent-strong` is its hover, `accent-soft` its tint.
- **Status colour is information, not decoration.** Every state maps to a
  `Tone`: `accent` agreed or issued, `progress` under way, `success` finished and correct, `warn` needs a
  look, `danger` wrong, `muted` inactive, `neutral` otherwise. The maps live in
  `src/lib/labels.ts` (`INVOICE_TONE`, `PURCHASE_TONE`, `SERVICE_TONE`,
  `MOVE_TONE`) — a status must never be given a colour at the call site.
  Each tone is a trio (`text-x`, `bg-x-soft`, `border-x-line`) and every text
  colour clears 4.5:1 on white and on its own tint.
- Every number renders inside `<Num>` — it applies tabular figures, LTR
  isolation and `nowrap`, so digits stay aligned inside RTL and a document
  number never breaks at its hyphens.
- **Logical properties only**: `ms-/me-`, `ps-/pe-`, `start-/end-`, `text-start`,
  `text-end`, `border-s/border-e`. Never `ml-`, `pr-`, `left-`, `text-left`.
- Muted text `text-muted`, faint `text-faint`. Both clear 4.5:1 on white; do
  not reach for a lighter grey.
- Tailwind colour tokens available: canvas, surface, sunken, line, line-strong,
  ink, muted, faint, accent, accent-strong, accent-soft, accent-line, danger,
  danger-soft, danger-line, warn, warn-soft, warn-line, progress, progress-soft, press.
- **Money on a KPI tile uses `formatMoneyCompact`; everywhere else uses
  `formatMoney`.** A rounded figure is for scanning. A figure that is being
  checked — a table cell, a document total, a report line — is always exact.
  Chart axis ticks use `formatNumberCompact`: the currency is already implied.
- A name in another script than the page goes in `<bdi>`, or its full stop jumps
  to the wrong end.
- **Three or four exclusive choices are a `Segmented`, not a `Select`** — the
  current choice should stay visible.
- **`cn()` is a plain join, not `tailwind-merge`.** A utility passed at a call
  site does not reliably beat one already in a component's base class, so you
  cannot hide a `Button` with `className="hidden sm:inline-flex"`. Wrap it.

## Verify before reporting done

Run `npx tsc --noEmit` from the repo root. It must be silent.

## Money, papers, settings and the bell

- **The dollar is the main currency** and is fixed once any amount is stored (`hasMoneyRecords`). Every
  document and payment keeps the rate it was written at. Rates are edited with `RatesForm` only.
- **Levels include `own` and the question `draft`** (`permissions.ts`). A technician writes quotes and draft
  invoices and opens only their own; open a document with `opensDocument`, never with `can(…, "view")` alone.
- **Cash box** (`src/lib/cash.ts`): the balance is worked out from cash payments, cash expenses and
  `cashEntries`. A count is an entry holding the difference, never an edit of a balance.
- **Quick money entry** goes through the windows in `money-windows.tsx`; `Figures` shows totals above a list
  and `Choice` replaces a menu of up to about eight options.
- **Documents**: `DocumentEditor` writes invoices, quotes and orders; `DocumentLines` shows them;
  `PrintButton` opens `/print/<kind>/<id>`, the page the PDF is made from. Never print a detail page.
- **Customers and suppliers**: `PartyActions` holds the buttons, `LedgerCard` the running account
  (`src/lib/statement.ts`).
- **Every list exports to Excel** through `DataTable` (`exportName`). A column holding a code needs `excel`.
- **Settings** are one page per subject under `settings/layout.tsx`. `SettingsForm` sends only what changed.
- **Audit log in words**: `src/lib/audit-words.ts`. A new stored field needs a name there
  (`audit.field.<key>` or `label.<key>`), or its changes are not shown.
- **The bell** (`src/lib/bell.ts`) is read from the audit log and says what *happened*; how things stand now
  belongs on the dashboard. Each event decides which roles may hear it.
- **Today is Syria's today**: use `today()`, `dayOf()` and `timeOf()` from `dates.ts`. The server runs on UTC.
- **Arabic is everyday Syrian** and says زبون, مورّد, طلب شراء, بطاقة صيانة. The `print.`, `statement.` and
  `mail.` keys stay formal: they leave the company.
