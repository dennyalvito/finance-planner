import { z } from "zod"
import { loadPages } from "@/data/pagination"
import { transactionSchema, rupiah } from "@/domain/ledger"
import type { GuestImport } from "@/domain/ledger"
import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database, Tables } from "@/data/database.types"
import type {
  FinanceRepository,
  FinanceSnapshot,
} from "@/data/finance-repository.types"
import type {
  Budget,
  Category,
  FinanceTransaction,
  NewTransaction,
  TransactionType,
} from "@/domain/finance"
import { monthKey } from "@/domain/finance"

type CategoryRow = Tables<"categories">
type TransactionRow = Tables<"transactions">
type BudgetRow = Tables<"budgets">

function safeRupiah(value: number, field: string) {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${field} is outside the supported rupiah range.`)
  }

  return value
}

export function mapCategoryRow(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    isCustom: row.is_custom,
  }
}

export function mapTransactionRow(row: TransactionRow): FinanceTransaction {
  return {
    id: row.id,
    merchant: row.merchant ?? undefined,
    source: transactionSchema.shape.source.parse(row.source),
    reference: row.reference ?? undefined,
    guestId: row.guest_id ?? undefined,
    type: row.type,
    amount: safeRupiah(row.amount, "Transaction amount"),
    categoryId: row.category_id,
    date: row.date,
    note: row.note,
    createdAt: Date.parse(row.created_at),
  }
}

export function mapBudgetRow(row: BudgetRow): Budget {
  return {
    id: row.id,
    categoryId: row.category_id,
    amount: safeRupiah(row.amount, "Budget amount"),
    month: row.month.slice(0, 7),
    updatedAt: Date.parse(row.updated_at),
  }
}

export function createSupabaseFinanceRepository(
  client: SupabaseClient<Database>,
  userId: string
): FinanceRepository {
  async function load(): Promise<FinanceSnapshot> {
    const [transactions, categories, budgets] = await Promise.all([
      loadPages<TransactionRow>((from, to) =>
        client
          .from("transactions")
          .select("*", { count: "exact" })
          .eq("user_id", userId)
          .order("date", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to)
      ),
      loadPages<CategoryRow>((from, to) =>
        client
          .from("categories")
          .select("*", { count: "exact" })
          .or(`user_id.is.null,user_id.eq.${userId}`)
          .order("name")
          .order("id")
          .range(from, to)
      ),
      loadPages<BudgetRow>((from, to) =>
        client
          .from("budgets")
          .select("*", { count: "exact" })
          .eq("user_id", userId)
          .order("id")
          .range(from, to)
      ),
    ])
    return {
      transactions: transactions.map(mapTransactionRow),
      categories: categories.map(mapCategoryRow),
      budgets: budgets.map(mapBudgetRow),
    }
  }

  async function importGuest(plan: GuestImport) {
    const { data, error } = await client.rpc("import_guest_ledger", {
      expected_user: userId,
      entries: plan.transactions.map((t) => ({
        id: t.id,
        category_id: t.categoryId,
        date: t.date,
        amount: t.amount,
        type: t.type,
        note: t.note,
        source: t.source,
        merchant: t.merchant || null,
        reference: t.reference ?? null,
      })),
      limits: plan.budgets.map((b) => ({
        category_id: b.categoryId,
        amount: b.amount,
        month: b.month + "-01",
      })),
    })
    if (error) throw error
    return z
      .object({ transactions: z.number().int(), budgets: z.number().int() })
      .parse(data)
  }

  function values(transaction: NewTransaction) {
    const t = transactionSchema.parse(transaction)
    return {
      type: t.type,
      amount: t.amount,
      category_id: t.categoryId,
      date: t.date,
      note: t.note,
      ...(t.merchant !== undefined ? { merchant: t.merchant || null } : {}),
      ...(t.reference ? { reference: t.reference } : {}),
      ...(t.source !== "manual" ? { source: t.source } : {}),
    }
  }

  async function addTransaction(transaction: NewTransaction) {
    const { error } = await client
      .from("transactions")
      .insert({ user_id: userId, ...values(transaction) })
    if (error) throw error
  }

  async function deleteTransaction(id: string) {
    const { data, error } = await client
      .from("transactions")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle()

    if (error) throw error
    if (!data) throw new Error("Transaction was not found.")
  }

  async function updateTransaction(id: string, transaction: NewTransaction) {
    const { data, error } = await client
      .from("transactions")
      .update(values(transaction))
      .eq("id", id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle()

    if (error) throw error
    if (!data) throw new Error("Transaction was not found.")
  }

  async function createCategory(name: string, type: TransactionType) {
    const { data, error } = await client
      .from("categories")
      .insert({
        id: `category-${globalThis.crypto.randomUUID()}`,
        user_id: userId,
        name: name.trim(),
        type,
        is_custom: true,
      })
      .select("id,user_id,name,type,is_custom,created_at")
      .single()

    if (error) throw error
    return mapCategoryRow(data)
  }

  async function updateCategory(id: string, name: string) {
    const { data, error } = await client
      .from("categories")
      .update({ name: name.trim() })
      .eq("id", id)
      .eq("user_id", userId)
      .eq("is_custom", true)
      .select("id")
      .maybeSingle()

    if (error) throw error
    if (!data) throw new Error("Custom category was not found.")
  }

  async function deleteCategory(id: string) {
    const { data, error } = await client
      .from("categories")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .eq("is_custom", true)
      .select("id")
      .maybeSingle()

    if (error) throw error
    if (!data) throw new Error("Custom category was not found.")
  }

  async function saveBudget(categoryId: string, amount: number) {
    const month = `${monthKey(new Date())}-01`
    const { error } = await client.from("budgets").upsert(
      {
        user_id: userId,
        category_id: categoryId,
        month,
        amount: rupiah.parse(amount),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,month,category_id" }
    )

    if (error) throw error
  }

  async function deleteBudget(categoryId: string, month: string) {
    const { data, error } = await client
      .from("budgets")
      .delete()
      .eq("user_id", userId)
      .eq("category_id", categoryId)
      .eq("month", `${month}-01`)
      .select("id")
      .maybeSingle()

    if (error) throw error
    if (!data) throw new Error("Budget was not found.")
  }

  return {
    storage: "cloud",
    load,
    importGuest,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    createCategory,
    updateCategory,
    deleteCategory,
    saveBudget,
    deleteBudget,
    clearDemoTransactions: async () => undefined,
  }
}
