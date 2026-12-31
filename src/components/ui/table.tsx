"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/i18n/context";
import { saveExcel } from "@/lib/excel";
import { today } from "@/lib/dates";
import { Avatar, Badge, Button, Num, type Tone } from "./primitives";
import { EmptyState } from "./page";
import { IconButton, ListToolbar } from "./list-toolbar";
import { useToast } from "./toast";
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronDown,
  IconChevronEnd,
  IconChevronStart,
  IconSheet,
} from "./icons";

export interface Column<T> {
  key: string;
  header: string;
  /** Numbers and dates go at the inline end; text stays at the start. */
  align?: "start" | "end" | "center";
  /** Sort key. Omit to make the column unsortable. */
  sort?: (row: T) => string | number;
  /** Extra text this column contributes to the free-text search. */
  search?: (row: T) => string;
  render: (row: T) => ReactNode;
  width?: string;
  /**
   * Column priority. A table should show the four or five columns you actually
   * scan; the rest are one row-click away in the drawer.
   *
   *   (default)        always visible in the table
   *   tertiary: true   hidden when the table is narrow — reference data
   *
   * What counts is the table's own width, not the window's: a record docked
   * beside the list narrows it. Narrower still, the `phone: "meta"` columns
   * fold under the name.
   *
   * Below `md` there is no table at all: see `phone`.
   */
  tertiary?: boolean;
  /**
   * Where the column goes in the two-line row a phone shows instead of a
   * table. The column without a `width` is always the first line. The last
   * `align: "end"` column is the figure at the end unless another is marked.
   *
   *   "meta"   on the muted second line
   *   "tag"    a status badge under the figure
   *   "value"  the figure at the end of the row
   */
  phone?: "meta" | "tag" | "value";
  /** What the phone row shows here, when it should differ from the table. */
  phoneRender?: (row: T) => ReactNode;
  /** What the column puts in an Excel file. Its sort value unless given, so give it when that is a code and not a word. */
  excel?: (row: T) => string | number;
  /** Only in the Excel file, never on the page. */
  excelOnly?: boolean;
}

/** One heading in a grouped list: a status tag and how many rows it holds. */
export interface RowGroup {
  key: string;
  label: string;
  tone: Tone;
}

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /**
   * Row click handler. Every list in this app opens a drawer over the list
   * rather than navigating, so this is how a row becomes interactive.
   */
  onRowClick?: (row: T) => void;
  /** The row whose record is open beside the list. */
  selectedKey?: string | null;
  searchable?: boolean;
  filters?: ReactNode;
  /** True while any filter is narrowing the list; puts a dot on the icon. */
  filtersActive?: boolean;
  /** Icon buttons for the toolbar, beside the filter. */
  extra?: ReactNode;
  /** The page's main action, at the end of the toolbar. */
  action?: ReactNode;
  emptyTitle?: string;
  emptyHint?: string;
  emptyAction?: ReactNode;
  pageSize?: number;
  /** The name behind the letter tile that leads each row of the table. A phone gives that room to the name. */
  avatar?: (row: T) => string;
  /**
   * Groups the rows under status headings, in the order `groups` lists them.
   * Sorting by a column header drops the headings until the sort is cleared.
   */
  groups?: RowGroup[];
  groupOf?: (row: T) => string;
  /** Groups that start folded — finished work, usually. */
  folded?: string[];
  /** Names the Excel file, and puts the button for it in the toolbar. */
  exportName?: string;
  /** What the groups are, as a column title in the Excel file. The status unless given. */
  groupHeader?: string;
}

/** Rows shown per group before "show all". */
const GROUP_PREVIEW = 8;

export function DataTable<T>({
  rows,
  columns: all,
  rowKey,
  onRowClick,
  selectedKey,
  searchable = true,
  filters,
  filtersActive,
  extra,
  action,
  emptyTitle,
  emptyHint,
  emptyAction,
  pageSize = 25,
  avatar,
  groups,
  groupOf,
  folded = [],
  exportName,
  groupHeader,
}: Props<T>) {
  const { t, locale } = useLocale();
  const toast = useToast();
  const body = useRef<HTMLTableSectionElement>(null);
  const columns = useMemo(() => all.filter((c) => !c.excelOnly), [all]);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [asc, setAsc] = useState(true);
  const [page, setPage] = useState(0);
  const [closed, setClosed] = useState<string[]>(folded);
  const [expanded, setExpanded] = useState<string[]>([]);

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((c) => {
        const text = c.search?.(row);
        return text ? text.toLowerCase().includes(q) : false;
      }),
    );
  }, [rows, query, columns]);

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sort) return searched;
    const copy = [...searched];
    copy.sort((a, b) => {
      const av = col.sort!(a);
      const bv = col.sort!(b);
      if (av === bv) return 0;
      const cmp = av < bv ? -1 : 1;
      return asc ? cmp : -cmp;
    });
    return copy;
  }, [searched, sortKey, asc, columns]);

  const grouped = Boolean(groups && groupOf && !sortKey);
  // What the list renders: headed groups, or one unheaded page of rows.
  const sections = useMemo(() => {
    if (!grouped) return null;
    return groups!
      .map((group) => ({ group, rows: sorted.filter((r) => groupOf!(r) === group.key) }))
      .filter((s) => s.rows.length > 0);
  }, [grouped, groups, groupOf, sorted]);

  const pageCount = grouped ? 1 : Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pageCount - 1);
  const visible = sorted.slice(current * pageSize, current * pageSize + pageSize);

  // Ascending, descending, then back to the order the page came in.
  function toggleSort(key: string) {
    if (sortKey !== key) {
      setSortKey(key);
      setAsc(true);
    } else if (asc) setAsc(false);
    else setSortKey(null);
    setPage(0);
  }

  function toggle(list: string[], key: string) {
    return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
  }

  const blocks = sections
    ? sections.map((s) => {
        // A search is a request to see everything that matches.
        const isClosed = !query && closed.includes(s.group.key);
        const all = query !== "" || expanded.includes(s.group.key);
        return {
          group: s.group as RowGroup | null,
          total: s.rows.length,
          isClosed,
          rows: isClosed ? [] : all ? s.rows : s.rows.slice(0, GROUP_PREVIEW),
        };
      })
    : [{ group: null as RowGroup | null, total: visible.length, isClosed: false, rows: visible }];

  const groupHeading = (b: (typeof blocks)[number]) =>
    b.group && (
      <button
        type="button"
        aria-expanded={!b.isClosed}
        onClick={() => setClosed((c) => toggle(c, b.group!.key))}
        className="hit flex items-center gap-2 h-9 pe-3 text-2xs text-muted hover:text-ink transition-colors"
      >
        <IconChevronDown
          size={16}
          className={cn(
            "transition-transform duration-[var(--dur-swift)]",
            b.isClosed && "-rotate-90 rtl:rotate-90",
          )}
        />
        <Badge tone={b.group.tone}>{b.group.label}</Badge>
        <Num>{b.total}</Num>
      </button>
    );

  const showAll = (b: (typeof blocks)[number]) =>
    b.group && !b.isClosed && b.rows.length < b.total ? (
      <button
        type="button"
        onClick={() => setExpanded((e) => [...e, b.group!.key])}
        className="hit h-9 text-2xs font-medium text-muted hover:text-ink hover:underline"
      >
        {t("list.showAll")} (<Num>{b.total}</Num>)
      </button>
    ) : null;

  // Every row the search and filters left, not only the page in view.
  function excel() {
    const cols = all.flatMap((c) => {
      const value = c.excel ?? c.sort;
      return value && c.header ? [{ header: c.header, value }] : [];
    });
    // The headings of a grouped list say something no column does.
    if (groups?.length && groupOf) {
      const label = new Map(groups.map((g) => [g.key, g.label]));
      cols.push({ header: groupHeader ?? t("label.status"), value: (r: T) => label.get(groupOf(r)) ?? "" });
    }
    saveExcel(`${exportName}-${today()}`, cols, sorted, locale === "ar").catch(() => toast(t("msg.error"), "danger"));
  }

  const titleCol = columns.find((c) => !c.width) ?? columns[0];
  const metaCols = columns.filter((c) => c.phone === "meta");
  const tagCol = columns.find((c) => c.phone === "tag");
  const valueCol =
    columns.find((c) => c.phone === "value") ??
    [...columns].reverse().find((c) => c.align === "end" && c.header && !c.phone && !c.tertiary);

  // Arrow keys walk the rows; with a record open, it follows along.
  function onRowKey(e: KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (e.target !== e.currentTarget || !onRowClick) return;
    if (e.key === "Enter") return onRowClick(row);
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...e.currentTarget.parentElement!.querySelectorAll<HTMLElement>("tr[data-row]")];
    const next = all[all.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)];
    next?.focus();
    if (selectedKey) next?.click();
  }

  // With a record docked beside the list, the arrows step through it wherever
  // the focus is: after a click in the panel, or on nothing at all.
  useEffect(() => {
    if (!selectedKey) return;
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (document.documentElement.dataset.docked === undefined) return;
      if (document.querySelector("[data-window]:not([inert]), [data-modal]")) return;
      const at = e.target as HTMLElement;
      if (at !== document.body && !at.closest("[role=dialog]") && !body.current?.contains(at)) return;
      if (at.closest("input, select, textarea, [contenteditable=true]")) return;
      const all = [...(body.current?.querySelectorAll<HTMLElement>("tr[data-row]") ?? [])];
      const here = all.findIndex((r) => r.getAttribute("aria-selected") === "true");
      if (here < 0) return;
      e.preventDefault();
      const next = all[here + (e.key === "ArrowDown" ? 1 : -1)];
      next?.focus();
      next?.click();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedKey]);

  // Figures line up on their decimals, so they keep to the right in both
  // directions; everything else follows the page.
  const alignOf = (c: Column<T>) =>
    c.align === "end" ? "text-end rtl:text-start" : c.align === "center" ? "text-center" : "text-start";
  const showOf = (c: Column<T>) =>
    c.tertiary ? "hidden @4xl:table-cell" : c.phone === "meta" ? "hidden @3xl:table-cell" : "";

  return (
    <div>
      {(searchable || filters || action || exportName) && (
        <ListToolbar
          query={searchable ? query : undefined}
          onQuery={
            searchable
              ? (q) => {
                  setQuery(q);
                  setPage(0);
                }
              : undefined
          }
          filters={filters}
          filtersActive={filtersActive}
          extra={
            <>
              {extra}
              {exportName && sorted.length > 0 && (
                <span className="max-md:hidden">
                  <IconButton label={t("action.excel")} onClick={excel}>
                    <IconSheet size={18} />
                  </IconButton>
                </span>
              )}
            </>
          }
          action={action}
        />
      )}

      {/* Phone: two-line rows ----------------------------------------- */}
      <div className="md:hidden">
        {blocks.map((b) => (
          <section key={b.group?.key ?? "all"} className={cn(b.group && "mb-2")}>
            {groupHeading(b)}
            <ul>
              {b.rows.map((row) => {
                const body = (
                  <>
                    <span className="min-w-0 flex-1 text-start">
                      <span className="block text-xs font-medium truncate">
                        <span className="[unicode-bidi:plaintext]">{(titleCol.phoneRender ?? titleCol.render)(row)}</span>
                      </span>
                      {metaCols.length > 0 && (
                        <span className="flex items-center gap-x-3 min-w-0 text-2xs text-muted overflow-hidden whitespace-nowrap">
                          {metaCols.map((c) => {
                            const text = (c.phoneRender ?? c.render)(row);
                            return (
                              text && (
                                <span key={c.key} className="last:truncate">
                                  {text}
                                </span>
                              )
                            );
                          })}
                        </span>
                      )}
                    </span>
                    {(valueCol || tagCol) && (
                      <span className="shrink-0 flex flex-col items-end gap-0.5 text-xs">
                        {valueCol && valueCol !== titleCol && (valueCol.phoneRender ?? valueCol.render)(row)}
                        {tagCol && (tagCol.phoneRender ?? tagCol.render)(row)}
                      </span>
                    )}
                  </>
                );
                const cls = "w-full flex items-center gap-3 min-h-14 py-[7px] hairline-b";
                return (
                  <li key={rowKey(row)}>
                    {onRowClick ? (
                      <button
                        type="button"
                        onClick={() => onRowClick(row)}
                        className={cn(cls, "active:bg-sunken transition-colors")}
                      >
                        {body}
                      </button>
                    ) : (
                      <div className={cls}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
            {showAll(b)}
          </section>
        ))}
      </div>

      {/* Tablet and up: the table -------------------------------------- */}
      <div className="hidden md:block overflow-x-auto @container">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="hairline-b">
              {columns.map((c) => {
                const active = sortKey === c.key;
                return (
                  <th
                    key={c.key}
                    style={c.width ? { width: c.width } : undefined}
                    aria-sort={active ? (asc ? "ascending" : "descending") : undefined}
                    className={cn(
                      "h-9 px-2.5 font-medium text-2xs text-muted whitespace-nowrap",
                      alignOf(c),
                      showOf(c),
                    )}
                  >
                    {c.sort ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(c.key)}
                        className={cn(
                          "inline-flex items-center gap-1 h-9 hover:text-ink transition-colors",
                          active && "text-ink font-semibold",
                          c.align === "end" && "flex-row-reverse",
                        )}
                      >
                        {c.header}
                        {active && (asc ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />)}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody ref={body}>
            {blocks.map((b) => (
              <Fragment key={b.group?.key ?? "all"}>
                {b.group && (
                  <tr>
                    <td colSpan={columns.length} className="pt-3">
                      {groupHeading(b)}
                    </td>
                  </tr>
                )}
                {b.rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    // A row is a button for the keyboard too.
                    tabIndex={onRowClick ? 0 : undefined}
                    data-row
                    aria-selected={selectedKey === rowKey(row) || undefined}
                    onKeyDown={onRowClick ? (e) => onRowKey(e, row) : undefined}
                    className={cn(
                      "hairline-b transition-colors",
                      onRowClick && "cursor-pointer",
                      selectedKey === rowKey(row) ? "bg-accent-soft" : onRowClick && "hover:bg-sunken",
                    )}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn(
                          "h-11 px-2.5 align-middle",
                          // The column with no fixed width takes what is left,
                          // so a long name is cut rather than widening the
                          // whole table.
                          !c.width && "max-w-0 truncate",
                          alignOf(c),
                          showOf(c),
                        )}
                      >
                        {/* An inline isolate per cell: a Latin name keeps its
                            punctuation on its own end while the cell's
                            alignment still follows the page. */}
                        {c === titleCol ? (
                          <span className="flex items-center gap-3 min-w-0">
                            {avatar && <Avatar name={avatar(row)} />}
                            <span className="min-w-0">
                              <span className="block truncate font-medium">
                                <span className="[unicode-bidi:plaintext]">{c.render(row)}</span>
                              </span>
                              {metaCols.length > 0 && (
                                <span className="flex @3xl:hidden gap-x-3 text-2xs text-muted leading-4 overflow-hidden whitespace-nowrap">
                                  {metaCols.map((m) => {
                                    const text = (m.phoneRender ?? m.render)(row);
                                    return text && <span key={m.key}>{text}</span>;
                                  })}
                                </span>
                              )}
                            </span>
                          </span>
                        ) : (
                          <span className="[unicode-bidi:plaintext]">{c.render(row)}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                {showAll(b) && (
                  <tr>
                    <td colSpan={columns.length}>{showAll(b)}</td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {sorted.length === 0 && (
        <EmptyState
          compact
          title={query ? t("empty.noResults") : (emptyTitle ?? t("empty.none"))}
          hint={query ? t("empty.noResultsHint") : emptyHint}
          action={query ? undefined : emptyAction}
        />
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 mt-3 no-print">
          <span className="text-2xs text-faint num">
            {current * pageSize + 1}–{Math.min((current + 1) * pageSize, sorted.length)}{" "}
            {t("msg.ofTotal", { n: sorted.length })}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              onClick={() => setPage(Math.max(0, current - 1))}
              disabled={current === 0}
              aria-label={t("list.previousPage")}
            >
              <IconChevronStart className="rtl:rotate-180" />
            </Button>
            <span className="text-2xs text-muted num px-1">
              {current + 1} / {pageCount}
            </span>
            <Button
              variant="ghost"
              onClick={() => setPage(Math.min(pageCount - 1, current + 1))}
              disabled={current >= pageCount - 1}
              aria-label={t("list.nextPage")}
            >
              <IconChevronEnd className="rtl:rotate-180" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
