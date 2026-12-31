"use server";

import { revalidatePath } from "next/cache";
import { saveSettings, snapshot, transaction } from "@/lib/data/repository";
import type { CashEntry, Settings } from "@/lib/data/types";
import { guard } from "@/lib/auth/server";
import { cashBalances } from "@/lib/cash";
import { today } from "@/lib/dates";
import { cashCountInput, cashExchangeInput, cashMoveInput, settingsPatch } from "@/lib/inputs";
import { round2 } from "@/lib/money";
import { parse } from "@/lib/validate";
import { attempt, fail, ok, type Result } from "./shared";

function refresh() {
  for (const p of ["/", "/accounting"]) revalidatePath(p);
}

/** Money put into the box or taken out of it, for something that is not a payment or an expense. */
async function moveCashImpl(input: {
  date: string;
  kind: "in" | "out";
  currency: string;
  amount: number;
  note: string;
}): Promise<Result> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  const parsed = parse(() => cashMoveInput(input));
  if (!parsed.ok) return parsed;
  const { amount, ...data } = parsed.data;
  if (!data.note.trim()) return fail("msg.requiredField");

  await transaction((db, h) => {
    const ts = h.now();
    db.cashEntries.push({
      ...data,
      id: h.id(),
      amount: round2(data.kind === "in" ? amount : -amount),
      counted: null,
      groupId: null,
      byId: gate.member.user.id,
      createdAt: ts,
      updatedAt: ts,
    });
  });
  refresh();
  return ok(undefined);
}

/**
 * Someone counted the box. What is written down is the difference, worked out
 * inside the transaction, so a payment entered meanwhile is not counted twice.
 * A count with no difference is kept too: it says the box was right that day.
 */
async function countCashImpl(input: { currency: string; counted: number; note: string }): Promise<Result<number>> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  const parsed = parse(() => cashCountInput(input));
  if (!parsed.ok) return parsed;
  const { currency, counted, note } = parsed.data;

  const difference = await transaction((db, h) => {
    const expected = cashBalances(db).find((b) => b.currency === currency)?.amount ?? 0;
    const amount = round2(counted - expected);
    const ts = h.now();
    db.cashEntries.push({
      id: h.id(),
      date: today(),
      kind: "count",
      currency,
      amount,
      counted: round2(counted),
      groupId: null,
      note,
      byId: gate.member.user.id,
      createdAt: ts,
      updatedAt: ts,
    });
    return amount;
  });
  refresh();
  return ok(difference);
}

/** One currency changed for another: two entries, kept and removed together. */
async function exchangeCashImpl(input: {
  date: string;
  from: string;
  fromAmount: number;
  to: string;
  toAmount: number;
  note: string;
}): Promise<Result> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  const parsed = parse(() => cashExchangeInput(input));
  if (!parsed.ok) return parsed;
  const data = parsed.data;
  if (data.from === data.to) return fail("cash.sameCurrency");

  await transaction((db, h) => {
    const ts = h.now();
    const common: Omit<CashEntry, "id" | "currency" | "amount"> = {
      date: data.date,
      kind: "exchange",
      counted: null,
      groupId: h.id(),
      note: data.note,
      byId: gate.member.user.id,
      createdAt: ts,
      updatedAt: ts,
    };
    db.cashEntries.push(
      { ...common, id: h.id(), currency: data.from, amount: -round2(data.fromAmount) },
      { ...common, id: h.id(), currency: data.to, amount: round2(data.toAmount) },
    );
  });
  refresh();
  return ok(undefined);
}

async function deleteCashEntryImpl(id: string): Promise<Result> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  const outcome = await transaction((db): Result => {
    const row = db.cashEntries.find((c) => c.id === id);
    if (!row) return fail("msg.error", "not-found");
    db.cashEntries = db.cashEntries.filter((c) => c.id !== id && (!row.groupId || c.groupId !== row.groupId));
    return ok(undefined);
  });
  if (outcome.ok) refresh();
  return outcome;
}

/**
 * Today's exchange rates. The accountant changes these, and nothing else in
 * settings. Documents already written keep the rate they were written at.
 */
async function saveRatesImpl(currencies: Settings["currencies"]): Promise<Result> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  const parsed = parse(() => settingsPatch({ currencies }));
  if (!parsed.ok) return parsed;
  const base = (await snapshot()).settings.baseCurrency;
  const seen = new Set<string>();
  const clean = (parsed.data.currencies ?? [])
    .map((c) => (c.code === base ? { ...c, rate: 1 } : c))
    .filter((c) => !seen.has(c.code) && seen.add(c.code));
  if (!seen.has(base)) clean.unshift({ code: base, rate: 1 });
  await saveSettings({ currencies: clean });
  revalidatePath("/", "layout");
  return ok(undefined);
}

export async function moveCash(...args: Parameters<typeof moveCashImpl>): ReturnType<typeof moveCashImpl> {
  return attempt(() => moveCashImpl(...args));
}

export async function countCash(...args: Parameters<typeof countCashImpl>): ReturnType<typeof countCashImpl> {
  return attempt(() => countCashImpl(...args));
}

export async function exchangeCash(...args: Parameters<typeof exchangeCashImpl>): ReturnType<typeof exchangeCashImpl> {
  return attempt(() => exchangeCashImpl(...args));
}

export async function deleteCashEntry(
  ...args: Parameters<typeof deleteCashEntryImpl>
): ReturnType<typeof deleteCashEntryImpl> {
  return attempt(() => deleteCashEntryImpl(...args));
}

export async function saveRates(...args: Parameters<typeof saveRatesImpl>): ReturnType<typeof saveRatesImpl> {
  return attempt(() => saveRatesImpl(...args));
}
