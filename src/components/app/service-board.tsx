"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/i18n/context";
import type { Customer, JobCardTemplate, ServiceJob, ServiceStatus, User } from "@/lib/data/types";
import { serviceKey } from "@/lib/labels";
import { daysBetween, formatDate, today } from "@/lib/dates";
import { formatNumber } from "@/lib/money";
import { countedPhrase } from "@/lib/plural";
import { Avatar, Badge, Num } from "@/components/ui/primitives";
import { Picker } from "@/components/ui/picker";
import { IconDots, IconPlus } from "@/components/ui/icons";
import { columnTint, StatusPill } from "@/components/app/status-pill";
import { animateSpring, prefersReducedMotion, project } from "@/lib/motion/spring";

/**
 * The columns the workshop actually works. `delivered` is deliberately not one
 * of them: a delivered job is finished, and a column that only ever grows is a
 * column nobody reads. Delivered jobs are one toggle away instead.
 */
const COLUMNS: ServiceStatus[] = [
  "received",
  "diagnosed",
  "awaiting_parts",
  "in_progress",
  "done",
];

const ALL_STATUSES: ServiceStatus[] = [...COLUMNS, "delivered"];

/** Pixels of pointer travel before a press commits to a drag, not a click. */
const DRAG_THRESHOLD = 6;
/** Only samples from this recent a window feed the release-velocity estimate. */
const VELOCITY_WINDOW_MS = 100;
/** Within this distance of the board's edge, a dragged card scrolls it. */
const EDGE = 72;
const SLIDE = { duration: 260, easing: "cubic-bezier(0.22, 0.8, 0.28, 1)" };

type Sample = { x: number; y: number; t: number };

type Drag = {
  id: string;
  from: ServiceStatus;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** Where the card sat when it was picked up. */
  rect: DOMRect | null;
  /** The copy that follows the pointer, above everything and never clipped. */
  ghost: HTMLElement | null;
  samples: Sample[];
  frame: number;
  /** Where the copy is, which trails the pointer slightly, and how it leans. */
  dx: number;
  dy: number;
  tilt: number;
  scale: number;
  last: number;
};

function velocityFromSamples(samples: Sample[]): { vx: number; vy: number } {
  const last = samples[samples.length - 1];
  let first = last;
  for (let i = samples.length - 1; i >= 0; i--) {
    first = samples[i];
    if (last.t - samples[i].t > VELOCITY_WINDOW_MS) break;
  }
  const dt = last.t - first.t || 1;
  return { vx: ((last.x - first.x) / dt) * 1000, vy: ((last.y - first.y) / dt) * 1000 };
}

/**
 * Repairs as columns by stage. Click a card to open it, drag it to move it.
 * A moved card goes to the top of its new column: while it is held, a gap opens
 * there and the other cards slide down for it.
 */
export function ServiceBoard({
  jobs,
  customers,
  users,
  shortages,
  template,
  showDelivered,
  openId,
  readOnly = false,
  onOpen,
  onMove,
  onNew,
}: {
  /** Already in the order the columns show them. */
  jobs: ServiceJob[];
  customers: Customer[];
  users: User[];
  /** Job id → the parts it is short. */
  shortages: Record<string, unknown[]>;
  /** Says which fields show on a card. */
  template: JobCardTemplate;
  showDelivered: boolean;
  /** The job whose card is open beside the board. */
  openId?: string | null;
  /** For roles that may look but not move: no drag, no move menu. */
  readOnly?: boolean;
  onOpen: (id: string) => void;
  onMove: (id: string, status: ServiceStatus) => void;
  /** Starts a new job in the given column. */
  onNew?: (status: ServiceStatus) => void;
}) {
  const { t, locale } = useLocale();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<ServiceStatus | null>(null);

  const boardRef = useRef<HTMLDivElement>(null);
  const columnRefs = useRef(new Map<ServiceStatus, HTMLElement>());
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const drag = useRef<Drag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const landing = useRef<{ id: string; ghost: HTMLElement; vx: number; vy: number; tilt: number; scale: number } | null>(null);
  /** Set while a finished drag's click is still on its way. */
  const swallowClick = useRef(false);
  const places = useRef(new Map<string, { status: ServiceStatus; top: number }>());

  const columns = showDelivered ? ALL_STATUSES : COLUMNS;

  useEffect(
    () => () => {
      stop.current?.();
      drag.current?.ghost?.remove();
      landing.current?.ghost.remove();
    },
    [],
  );

  function columnAt(x: number): ServiceStatus | null {
    for (const status of columns) {
      const r = columnRefs.current.get(status)?.getBoundingClientRect();
      if (r && x >= r.left && x <= r.right) return status;
    }
    return null;
  }

  function handlePointerDown(e: React.PointerEvent, job: ServiceJob) {
    // Touch keeps the move menu as its only path: the columns scroll sideways
    // on a phone, and a card that also claimed the gesture would fight that.
    if (readOnly || e.pointerType === "touch" || e.button !== 0 || drag.current || landing.current) return;
    drag.current = {
      id: job.id,
      from: job.status,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      rect: null,
      ghost: null,
      samples: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }],
      frame: 0,
      dx: 0,
      dy: 0,
      tilt: 0,
      scale: 1,
      last: 0,
    };
    const onMovePointer = (ev: PointerEvent) => handlePointerMove(ev);
    const onUp = (ev: PointerEvent) => ev.pointerId === drag.current?.pointerId && finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !drag.current?.ghost) return;
      ev.preventDefault();
      ev.stopPropagation();
      finish(false);
    };
    window.addEventListener("pointermove", onMovePointer);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    stop.current = () => {
      window.removeEventListener("pointermove", onMovePointer);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
      document.documentElement.style.cursor = "";
      stop.current = null;
    };
  }

  function lift(d: Drag) {
    const el = cardRefs.current.get(d.id);
    if (!el) return;
    d.rect = el.getBoundingClientRect();
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.setAttribute("aria-hidden", "true");
    ghost.inert = true;
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${d.rect.left}px`,
      top: `${d.rect.top}px`,
      width: `${d.rect.width}px`,
      height: `${d.rect.height}px`,
      margin: "0",
      zIndex: "60",
      pointerEvents: "none",
      willChange: "transform",
      transition: "box-shadow 200ms ease-out",
    });
    document.body.append(ghost);
    void ghost.offsetWidth; // so the shadow grows from the card's own
    ghost.style.boxShadow = "var(--shadow-lift)";
    d.ghost = ghost;
    document.documentElement.style.cursor = "grabbing";
    setDragging(d.id);
    setOver(d.from);
    d.last = performance.now();
    d.frame = requestAnimationFrame(follow);
  }

  /** Once a frame: keep the copy on the pointer, and scroll near an edge. */
  function follow(now: number) {
    const d = drag.current;
    const board = boardRef.current;
    if (!d?.ghost || !board) return;
    // Close most of the gap to the pointer each frame, by elapsed time so it
    // feels the same on any screen. It leans into the direction it travels.
    const dt = Math.min(Math.max(now - d.last, 0), 64);
    d.last = now;
    const still = prefersReducedMotion();
    const ease = (ms: number) => (still ? 1 : 1 - Math.exp(-dt / ms));
    const stepX = (d.x - d.startX - d.dx) * ease(26);
    d.dx += stepX;
    d.dy += (d.y - d.startY - d.dy) * ease(26);
    const lean = still || !dt ? 0 : Math.max(-4, Math.min(4, (stepX / dt) * 2.4));
    d.tilt += (lean - d.tilt) * ease(90);
    d.scale += ((still ? 1 : 1.025) - d.scale) * ease(70);
    d.ghost.style.transform = `translate(${d.dx}px, ${d.dy}px) rotate(${d.tilt}deg) scale(${d.scale})`;
    const r = board.getBoundingClientRect();
    const past = d.x < r.left + EDGE ? d.x - r.left - EDGE : d.x > r.right - EDGE ? d.x - r.right + EDGE : 0;
    if (past) board.scrollLeft += Math.max(-1, Math.min(1, past / EDGE)) * 14;
    setOver(columnAt(d.x));
    d.frame = requestAnimationFrame(follow);
  }

  function handlePointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    d.samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (d.samples.length > 8) d.samples.shift();
    if (!d.ghost && Math.hypot(d.x - d.startX, d.y - d.startY) >= DRAG_THRESHOLD) lift(d);
    if (d.ghost) e.preventDefault();
  }

  function finish(drop: boolean) {
    const d = drag.current;
    stop.current?.();
    drag.current = null;
    if (!d?.ghost) return;
    cancelAnimationFrame(d.frame);
    swallowClick.current = true;
    setTimeout(() => (swallowClick.current = false), 0);

    // Paused before letting go: that last sample is old, so there is no throw.
    const resting = performance.now() - d.samples[d.samples.length - 1].t > VELOCITY_WINDOW_MS;
    const { vx, vy } = resting ? { vx: 0, vy: 0 } : velocityFromSamples(d.samples);
    const target = drop ? (columnAt(d.x + project(vx)) ?? columnAt(d.x)) : null;
    landing.current = { id: d.id, ghost: d.ghost, vx, vy, tilt: d.tilt, scale: d.scale };
    setDragging(null);
    setOver(null);
    if (target && target !== d.from) onMove(d.id, target);
  }

  // The dropped card already sits in its new slot here, hidden; its copy flies
  // the rest of the way from wherever the pointer let go of it.
  useLayoutEffect(() => {
    const land = landing.current;
    if (!land || dragging) return;
    landing.current = null;
    const { ghost, vx, vy, tilt, scale } = land;
    const el = cardRefs.current.get(land.id);
    if (!el || prefersReducedMotion()) {
      ghost.remove();
      return;
    }
    const slot = el.getBoundingClientRect();
    ghost.style.transition = "box-shadow 380ms ease-out";
    ghost.style.boxShadow = "var(--shadow-card)";
    const at = new DOMMatrixReadOnly(getComputedStyle(ghost).transform);
    let x = parseFloat(ghost.style.left) + at.m41;
    let y = parseFloat(ghost.style.top) + at.m42;
    ghost.style.left = "0";
    ghost.style.top = "0";
    el.style.visibility = "hidden";
    // It straightens and settles with the distance still to go.
    const start = Math.max(1, Math.hypot(x - slot.left, y - slot.top));
    let near = 0;
    let done = false;
    const cancel: (() => void)[] = [];
    const settle = () => {
      if (done) return;
      done = true;
      cancel.forEach((c) => c());
      ghost.remove();
      el.style.visibility = "";
    };
    const paint = () => {
      if (done) return;
      const left = Math.hypot(x - slot.left, y - slot.top);
      const togo = Math.min(1, left / start);
      ghost.style.transform = `translate(${x}px, ${y}px) rotate(${tilt * togo}deg) scale(${1 + (scale - 1) * togo})`;
      // A spring creeps for a long time after it looks still. Two paints this
      // close mean it has arrived, and the card can be picked up again.
      near = left < 0.75 ? near + 1 : 0;
      if (near > 3) settle();
    };
    paint();
    const spring = { response: 0.3, onSettle: () => paint() };
    cancel.push(
      animateSpring({ ...spring, from: x, to: slot.left, velocity: vx, onUpdate: (v) => ((x = v), paint()) }),
      animateSpring({ ...spring, from: y, to: slot.top, velocity: vy, onUpdate: (v) => ((y = v), paint()) }),
    );
  }, [dragging, jobs]);

  // Where every card sits right now: the held one is already in the column it
  // is over, at the top, which is exactly where it will be once it is dropped.
  const held = dragging ? jobs.find((j) => j.id === dragging) : undefined;
  const arranged =
    held && over && over !== held.status
      ? [{ ...held, status: over }, ...jobs.filter((j) => j.id !== held.id)]
      : jobs;

  // Every other card slides from where it was to where it now is. Positions
  // are layout offsets, so scrolling and running animations do not skew them.
  useLayoutEffect(() => {
    const still = prefersReducedMotion();
    const next = new Map<string, { status: ServiceStatus; top: number }>();
    for (const job of arranged) {
      const el = cardRefs.current.get(job.id);
      if (!el) continue;
      const now = { status: job.status, top: el.offsetTop };
      next.set(job.id, now);
      const was = places.current.get(job.id);
      if (!was || still || job.id === dragging || el.style.visibility === "hidden") continue;
      const wasColumn = columnRefs.current.get(was.status);
      const nowColumn = columnRefs.current.get(now.status);
      let dx = wasColumn && nowColumn ? wasColumn.offsetLeft - nowColumn.offsetLeft : 0;
      let dy = was.top - now.top;
      if (!dx && !dy) continue;
      // Interrupted mid-slide: carry on from where it is on screen.
      const seen = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      dx += seen.m41;
      dy += seen.m42;
      for (const a of el.getAnimations()) if (a.id === "slide") a.cancel();
      // One that changes column passes over the others on its way.
      const zIndex = was.status === now.status ? "auto" : "5";
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, zIndex },
          { transform: "none", zIndex },
        ],
        { ...SLIDE, id: "slide" },
      );
    }
    places.current = next;
  });

  return (
    <div
      ref={boardRef}
      className={cn(
        // Full-bleed on a phone so the columns can scroll past the page gutter.
        "-mx-4 lg:mx-0 px-4 lg:px-0 overflow-x-auto pb-2",
        "[scrollbar-width:thin]",
      )}
    >
      <div className={cn("relative flex gap-3 items-start", dragging ? "[&_article]:pointer-events-none" : "snap-x snap-mandatory lg:snap-none")}>
        {columns.map((status) => {
          const cards = arranged.filter((j) => j.status === status);
          return (
            <section
              key={status}
              aria-label={t(serviceKey(status))}
              ref={(el) => {
                if (el) columnRefs.current.set(status, el);
                else columnRefs.current.delete(status);
              }}
              className={cn(
                "shrink-0 snap-center w-[280px] max-w-[80vw] xl:w-auto xl:flex-1 xl:min-w-[12.75rem]",
                "rounded-md",
                columnTint(status),
              )}
            >
              <div className="flex items-center gap-2 h-10 ps-2.5 pe-1.5">
                <h3>
                  <StatusPill status={status} />
                </h3>
                <Num className="text-2xs text-muted">{formatNumber(cards.length, locale, 0)}</Num>
                {onNew && status !== "delivered" && (
                  <button
                    type="button"
                    onClick={() => onNew(status)}
                    aria-label={`${t("page.service.new")}: ${t(serviceKey(status))}`}
                    className="ms-auto hidden md:grid sideways:hidden place-items-center size-8 rounded-sm text-muted hover:text-ink hover:bg-ink/5 transition-colors"
                  >
                    <IconPlus size={16} />
                  </button>
                )}
              </div>

              {/* Tall even when empty: a stage with no cards still has to be a
                  target big enough to aim a dragged one at. */}
              <div className="px-1.5 pb-1.5 flex flex-col gap-1.5 min-h-32 xl:min-h-[max(260px,calc(100dvh-23rem))]">
                {cards.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      customer={customers.find((c) => c.id === job.customerId)}
                      technician={users.find((u) => u.id === job.technicianId)}
                      template={template}
                      short={shortages[job.id]?.length ?? 0}
                      held={dragging === job.id}
                      open={openId === job.id}
                      readOnly={readOnly}
                      cardRef={(el) => {
                        if (el) cardRefs.current.set(job.id, el);
                        else cardRefs.current.delete(job.id);
                      }}
                      onPointerDown={(e) => handlePointerDown(e, job)}
                      onOpen={(e) => {
                        // A modified click still opens the full page in a tab.
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                        e.preventDefault();
                        if (!swallowClick.current) onOpen(job.id);
                      }}
                      onMove={(s) => onMove(job.id, s)}
                    />
                ))}
                {onNew && status !== "delivered" && (
                  <button
                    type="button"
                    onClick={() => onNew(status)}
                    className="flex items-center gap-1.5 h-10 md:h-8 px-2 rounded-sm text-xs text-muted hover:text-ink hover:bg-ink/5 transition-colors"
                  >
                    <IconPlus size={16} />
                    {t("job.new")}
                  </button>
                )}
                {!onNew && cards.length === 0 && (
                  <p className="px-2 py-2 text-2xs text-muted">{t("service.emptyColumn")}</p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function JobCard({
  job,
  customer,
  technician,
  template,
  short,
  held,
  open,
  readOnly,
  cardRef,
  onPointerDown,
  onOpen,
  onMove,
}: {
  job: ServiceJob;
  customer?: Customer;
  technician?: User;
  template: JobCardTemplate;
  short: number;
  held: boolean;
  open: boolean;
  readOnly: boolean;
  cardRef: (el: HTMLElement | null) => void;
  onPointerDown: (e: React.PointerEvent) => void;
  onOpen: (e: React.MouseEvent) => void;
  onMove: (status: ServiceStatus) => void;
}) {
  const { t, locale } = useLocale();
  const age = daysBetween(job.date, today());
  const shows = (id: string) => template.fields.some((f) => f.id === id && f.onCard && !f.hidden);
  const own = template.fields.flatMap((f) => {
    const value = job.custom?.[f.id];
    if (!f.type || !f.onCard || f.hidden || value === undefined || value === false) return [];
    if (value === true) return [{ id: f.id, text: f.label ?? "" }];
    const text =
      f.type === "date" ? formatDate(String(value), locale) : typeof value === "number" ? formatNumber(value, locale) : value;
    return [{ id: f.id, text: f.type === "choice" ? text : `${f.label}: ${text}` }];
  });

  const tagged =
    short > 0 ||
    own.length > 0 ||
    (shows("warranty") && job.underWarranty) ||
    (shows("machine") && job.machineLabel) ||
    (shows("serial") && job.serialNo) ||
    (shows("labor") && job.laborCharge > 0);

  return (
    <article
      ref={cardRef}
      onPointerDown={onPointerDown}
      className={cn(
        "group relative shrink-0 scroll-mx-2 rounded-md bg-surface p-2.5 flex flex-col gap-1.5 select-none",
        "border shadow-card transition-[background-color,border-color,opacity] duration-[var(--dur-swift)]",
        open ? "border-accent ring-1 ring-accent" : "border-line",
        !open && "hover:bg-[color-mix(in_srgb,var(--color-surface)_96%,var(--color-ink))]",
        // The gap a held card will drop into.
        held && "anim-fade border-transparent! bg-ink/[0.045]! shadow-none! [&>*]:invisible",
      )}
    >
      <div className={cn("min-w-0", !readOnly && "pe-7 lg:pe-0")}>
        {/* The whole card is the link. The browser would otherwise start
            dragging the link itself and cancel the card's own drag. */}
        <a
          href={"/service/" + job.id}
          draggable={false}
          onClick={onOpen}
          className="block text-xs font-medium leading-snug line-clamp-3 after:absolute after:inset-0 after:rounded-md outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent"
        >
          <bdi>{job.reportedFault || job.machineLabel || job.number}</bdi>
        </a>
        {shows("customer") && (
        <p className="text-2xs text-muted truncate mt-0.5">
          <bdi>{customer?.name ?? "—"}</bdi>
        </p>
        )}
      </div>

      {tagged && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {shows("machine") && job.machineLabel && (
            <Badge tone="neutral" className="max-w-full">
              <bdi className="truncate">{job.machineLabel}</bdi>
            </Badge>
          )}
          {short > 0 && <Badge tone="warn">{t("service.shortageOf", { n: short })}</Badge>}
          {shows("warranty") && job.underWarranty && <Badge tone="success">{t("label.warranty")}</Badge>}
          {shows("serial") && job.serialNo && (
            <Badge tone="neutral">
              <Num>{job.serialNo}</Num>
            </Badge>
          )}
          {shows("labor") && job.laborCharge > 0 && (
            <Badge tone="neutral">
              <Num>{formatNumber(job.laborCharge, locale)}</Num>
            </Badge>
          )}
          {own.map((o) => (
            <Badge key={o.id} tone="neutral" className="max-w-full">
              <bdi className="truncate">{o.text}</bdi>
            </Badge>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-2xs text-muted">
        {shows("technician") && technician && <Avatar person name={technician.name} className="size-5" />}
        <span className="flex-1 min-w-0 truncate">
          <bdi>{shows("technician") && technician?.name}</bdi>
        </span>
        {shows("date") && (
          <span className="shrink-0">{age < 1 ? t("service.today") : t("service.daysOpen", { d: countedPhrase(locale, "day", age) })}</span>
        )}
      </div>

      {/* Touch has no drag, so every card also carries a move menu. A mouse
          sees it on hover, a keyboard when it is reached. */}
      {!readOnly && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-0.5 end-0.5 lg:top-1.5 lg:end-1.5 lg:opacity-0 group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 transition-opacity"
        >
          <Picker
            label={t("service.moveTo")}
            align="end"
            value={job.status}
            onChange={(s) => onMove(s as ServiceStatus)}
            className="grid place-items-center size-11 lg:size-7 rounded-sm text-muted lg:bg-surface lg:border lg:border-line hover:text-ink hover:bg-sunken transition-colors"
            options={ALL_STATUSES.map((s) => ({
              value: s,
              label: t(serviceKey(s)),
              node: <StatusPill status={s} />,
              group: t("service.moveTo"),
            }))}
          >
            <IconDots size={16} />
          </Picker>
        </div>
      )}
    </article>
  );
}
