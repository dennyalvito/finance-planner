import { getFinanceDatabase } from "./finance-repository"
import { planSchema } from "@/domain/wellbeing"
import type { Plan } from "@/domain/wellbeing"
import { getSupabaseClient } from "@/utils/supabase"

const key = "spending-plan-v1"
export async function readPlan(userId?: string): Promise<Plan | null> {
  if (userId) {
    const client = getSupabaseClient()
    if (!client) throw new Error("Account unavailable")
    const { data, error } = await client
      .from("spending_plans")
      .select("plan")
      .eq("user_id", userId)
      .maybeSingle()
    if (error) throw error
    return data ? planSchema.parse(data.plan) : null
  }
  const value = await getFinanceDatabase()?.settings.get(key)
  return value ? planSchema.parse(JSON.parse(value.value)) : null
}
export async function writePlan(value: Plan | null, userId?: string) {
  const plan = value && planSchema.parse(value)
  if (userId) {
    const client = getSupabaseClient()
    if (!client) throw new Error("Account unavailable")
    const table = client.from("spending_plans")
    const { error } = plan
      ? await table.upsert({ user_id: userId, plan })
      : await table.delete().eq("user_id", userId)
    if (error) throw error
    return
  }
  const db = getFinanceDatabase()
  if (!db) throw new Error("Device storage unavailable")
  if (plan) await db.settings.put({ key, value: JSON.stringify(plan) })
  else await db.settings.delete(key)
}
