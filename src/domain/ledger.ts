import { z } from "zod"
import type { FinanceSnapshot } from "@/data/finance-repository.types"
import type { FinanceTransaction } from "@/domain/finance"

export const rupiah = z.number().int().positive()
export const transactionSchema = z.object({
  type: z.enum(["income", "expense"]),
  amount: rupiah,
  date: z.iso.date(),
  categoryId: z.string().min(1).max(100),
  note: z.string().max(500),
  merchant: z.string().trim().max(120).optional(),
  reference: z.string().trim().min(1).max(160).optional(),
  source: z
    .enum(["manual", "email", "receipt", "screenshot", "csv", "recurring"])
    .default("manual"),
})
const guestEntry = transactionSchema.extend({ id: z.string().min(1).max(120) })
const guestLimit = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  categoryId: z.string().min(1).max(100),
  amount: rupiah,
})

export type GuestImport = {
  transactions: z.infer<typeof guestEntry>[]
  budgets: z.infer<typeof guestLimit>[]
}
export type ImportCounts = { transactions: number; budgets: number }

function referenceKey(t: Pick<FinanceTransaction, "reference" | "source">) {
  return t.reference
    ? JSON.stringify([t.source ?? "manual", t.reference])
    : undefined
}

// Equal amounts or notes are not proof of identity. Preserve legitimate repeat purchases.
export function planImport(guest: FinanceSnapshot, account: FinanceSnapshot) {
  const categories = new Map(
    account.categories.filter((c) => !c.isCustom).map((c) => [c.id, c.type])
  )
  const ids = new Set(account.transactions.map((t) => t.guestId))
  const refs = new Set(account.transactions.map(referenceKey))
  const limits = new Set(
    account.budgets.map((b) => b.month + ":" + b.categoryId)
  )
  const plan: GuestImport = { transactions: [], budgets: [] }
  let invalid = 0,
    existing = 0,
    demos = 0
  for (const row of guest.transactions) {
    if (row.isDemo) {
      demos++
      continue
    }
    const { data: t } = guestEntry.safeParse(row)
    if (!t || categories.get(t.categoryId) !== t.type) {
      invalid++
      continue
    }
    const ref = referenceKey(t)
    if (ids.has(t.id) || (ref && refs.has(ref))) {
      existing++
      continue
    }
    ids.add(t.id)
    if (ref) refs.add(ref)
    plan.transactions.push(t)
  }
  for (const row of guest.budgets) {
    const { data: b } = guestLimit.safeParse(row)
    if (!b || categories.get(b.categoryId) !== "expense") {
      invalid++
      continue
    }
    const key = b.month + ":" + b.categoryId
    if (limits.has(key)) {
      existing++
      continue
    }
    limits.add(key)
    plan.budgets.push(b)
  }
  return { plan, existing, invalid, demos }
}

function csvField(value: string) {
  const safe = /^[\s\p{Cc}]*[=+@-]/u.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function transactionCsv({
  transactions,
  categories,
}: Pick<FinanceSnapshot, "transactions" | "categories">) {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  return [
    [
      "Date",
      "Type",
      "Amount (IDR)",
      "Category",
      "Merchant",
      "Note",
      "Source",
      "Reference",
    ],
    ...transactions.map((t) => [
      t.date,
      t.type,
      String(t.amount),
      names.get(t.categoryId) ?? t.categoryId,
      t.merchant ?? "",
      t.note,
      t.source ?? "manual",
      t.reference ?? "",
    ]),
  ]
    .map((row) => row.map(csvField).join(","))
    .join("\r\n")
}

export function ledgerJson({
  transactions,
  categories,
  budgets,
}: FinanceSnapshot) {
  return JSON.stringify(
    { version: 1, currency: "IDR", transactions, categories, budgets },
    null,
    2
  )
}

export function matchesTransaction(
  t: FinanceTransaction,
  category: string,
  query: string
) {
  const text = query.trim().toLowerCase()
  if (!text) return true
  if (
    [category, t.note, t.merchant, t.reference, t.source ?? "manual"].some(
      (value) => value?.toLowerCase().includes(text)
    )
  )
    return true
  const amount = text.replace(/^rp\s*/, "").replace(/[.,\s]/g, "")
  return !!amount && String(t.amount) === amount
}
