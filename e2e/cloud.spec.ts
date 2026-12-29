import { createClient } from "@supabase/supabase-js"
import { expect, test } from "@playwright/test"

import type { Database } from "../src/data/database.types"

const supabaseUrl =
  process.env.COIN_E2E_SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const publishableKey =
  process.env.COIN_E2E_SUPABASE_PUBLISHABLE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const testEmail = process.env.COIN_E2E_USER_EMAIL
const testPassword = process.env.COIN_E2E_USER_PASSWORD
const cloudTestConfigured = Boolean(
  supabaseUrl && publishableKey && testEmail && testPassword
)

test.describe("authenticated cloud workspace", () => {
  test.skip(
    !cloudTestConfigured,
    "Set dedicated COIN_E2E Supabase credentials to run cloud workflows."
  )

  test("persists cloud data and restores the earlier guest workspace on sign-out", async ({
    page,
  }) => {
    const client = createClient<Database>(supabaseUrl!, publishableKey!, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
    const { data, error } = await client.auth.signInWithPassword({
      email: testEmail!,
      password: testPassword!,
    })

    expect(error).toBeNull()
    expect(data.session).not.toBeNull()

    const projectRef = new URL(supabaseUrl!).hostname.split(".")[0]
    const storageKey = `sb-${projectRef}-auth-token`
    const guestNote = `Preserved guest ${crypto.randomUUID()}`
    const cloudNote = `Cloud persistence ${crypto.randomUUID()}`
    const editedCloudNote = `${cloudNote} edited`

    await page.goto("/transactions")
    await page.locator('[data-app-ready="true"]').waitFor()
    await page.getByTestId("add-transaction-desktop").click()
    await page.getByLabel("Amount in IDR").fill("11000")
    await page.getByLabel("Note").fill(guestNote)
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Add transaction" })
      .click()
    await expect(page.getByText(guestNote)).toBeVisible()

    await page.evaluate(
      ([key, session]) => localStorage.setItem(key, JSON.stringify(session)),
      [storageKey, data.session] as const
    )
    await page.reload()
    await page.locator('[data-app-ready="true"]').waitFor()

    await expect(
      page.getByText("Signed-in account", { exact: true }).first()
    ).toBeVisible()
    await expect(page.getByText(guestNote)).toHaveCount(0)

    await page.getByTestId("add-transaction-desktop").click()
    await page.getByLabel("Amount in IDR").fill("22000")
    await page.getByLabel("Note").fill(cloudNote)
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Add transaction" })
      .click()
    await expect(page.getByText(cloudNote)).toBeVisible()
    await expect
      .poll(async () => {
        const { data: persisted } = await client
          .from("transactions")
          .select("id")
          .eq("note", cloudNote)
        return persisted?.length ?? 0
      })
      .toBe(1)

    const cloudTransactionRow = page
      .locator("[data-transaction-row]")
      .filter({ hasText: cloudNote })
    await cloudTransactionRow
      .getByRole("button", { name: /Actions for/ })
      .click()
    await page.getByRole("menuitem", { name: "Edit" }).click()
    await page.getByLabel("Note").fill(editedCloudNote)
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByText("Transaction updated")).toBeVisible()
    await expect(page.getByText(editedCloudNote)).toBeVisible()
    await expect
      .poll(async () => {
        const { data: persisted } = await client
          .from("transactions")
          .select("id")
          .eq("note", editedCloudNote)
        return persisted?.length ?? 0
      })
      .toBe(1)

    await page.reload()
    await page.locator('[data-app-ready="true"]').waitFor()
    await expect(page.getByText(editedCloudNote)).toBeVisible()

    await page.goto("/profile")
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign out" })
      .click()
    await expect(page.getByText(/Signed out/)).toBeVisible()

    await page.goto("/transactions")
    await page.locator('[data-app-ready="true"]').waitFor()
    await expect(page.getByText(guestNote)).toBeVisible()
    await expect(page.getByText(editedCloudNote)).toHaveCount(0)

    const { error: cleanupError } = await client
      .from("transactions")
      .delete()
      .eq("note", editedCloudNote)

    expect(cleanupError).toBeNull()
  })

  test("previews guest rows and only copies them once after confirmation", async ({
    page,
  }) => {
    const client = createClient<Database>(supabaseUrl!, publishableKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await client.auth.signInWithPassword({
      email: testEmail!,
      password: testPassword!,
    })
    expect(error).toBeNull()
    const note = "Guest import " + crypto.randomUUID()
    const storageKey =
      "sb-" + new URL(supabaseUrl!).hostname.split(".")[0] + "-auth-token"
    const lookup = async () => {
      const response = await client
        .from("transactions")
        .select("id,merchant")
        .eq("note", note)
      expect(response.error).toBeNull()
      return response.data!
    }
    try {
      await page.goto("/transactions")
      await page.locator('[data-app-ready="true"]').waitFor()
      await page.getByTestId("add-transaction-desktop").click()
      await page.getByLabel("Amount in IDR").fill("35000")
      await page.getByLabel("Merchant", { exact: true }).fill("Maple Cafe")
      await page.getByLabel("Note", { exact: true }).fill(note)
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Add transaction" })
        .click()
      await expect(page.getByText("Maple Cafe")).toBeVisible()
      await page.evaluate(
        ([key, session]) => localStorage.setItem(key, JSON.stringify(session)),
        [storageKey, data.session] as const
      )
      await page.goto("/preferences")
      const review = page.getByRole("button", { name: "Review guest data" })
      await review.click()
      await expect(page.getByText("Maple Cafe")).toBeVisible()
      await page.getByRole("button", { name: "Cancel" }).click()
      expect(await lookup()).toHaveLength(0)
      await review.click()
      const confirm = page.getByRole("button", { name: "Confirm import" })
      await confirm.click()
      await expect(page.getByText(/Imported 1 transactions?/)).toBeVisible()
      expect(await lookup()).toMatchObject([{ merchant: "Maple Cafe" }])
      await review.click()
      await expect(confirm).toBeDisabled()
      await expect(page.getByText(/Skipped 1 already saved/)).toBeVisible()
    } finally {
      await client.from("transactions").delete().eq("note", note)
    }
  })

  test("keeps loaded account data read-only offline without an account database", async ({
    context,
    page,
  }) => {
    const client = createClient<Database>(supabaseUrl!, publishableKey!, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
    const { data, error } = await client.auth.signInWithPassword({
      email: testEmail!,
      password: testPassword!,
    })
    expect(error).toBeNull()
    expect(data.session).not.toBeNull()

    const projectRef = new URL(supabaseUrl!).hostname.split(".")[0]
    const storageKey = `sb-${projectRef}-auth-token`
    const cloudNote = `Read-only offline ${crypto.randomUUID()}`
    const { error: insertError } = await client.from("transactions").insert({
      user_id: data.user!.id,
      type: "expense",
      amount: 33_000,
      category_id: "food",
      date: "2026-08-29",
      note: cloudNote,
    })
    expect(insertError).toBeNull()

    await page.goto("/transactions")
    await page.evaluate(
      ([key, session]) => localStorage.setItem(key, JSON.stringify(session)),
      [storageKey, data.session] as const
    )
    await page.reload()
    await page.locator('[data-app-ready="true"]').waitFor()
    await expect(
      page.getByText("Signed-in account", { exact: true }).first()
    ).toBeVisible()
    await expect(page.getByText(cloudNote)).toBeVisible()
    expect(
      await page.evaluate(async () => {
        const databases = await indexedDB.databases()
        return databases.some((database) =>
          database.name?.startsWith("coin-account-")
        )
      })
    ).toBe(false)

    await context.setOffline(true)
    await expect(page.getByText("Viewing previously loaded data")).toBeVisible()
    await expect(page.getByText(cloudNote)).toBeVisible()
    await expect(page.getByTestId("add-transaction-desktop")).toBeDisabled()

    await context.setOffline(false)
    await expect(page.getByText("Viewing previously loaded data")).toHaveCount(
      0
    )
    await expect(page.getByTestId("add-transaction-desktop")).toBeEnabled()

    const { error: cleanupError } = await client
      .from("transactions")
      .delete()
      .eq("note", cloudNote)
    expect(cleanupError).toBeNull()
  })
})

test("keeps a saved account plan separate from device storage", async ({
  page,
}) => {
  test.skip(!cloudTestConfigured, "Requires a dedicated test account")
  const client = createClient<Database>(supabaseUrl!, publishableKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data, error } = await client.auth.signInWithPassword({
    email: testEmail!,
    password: testPassword!,
  })
  expect(error).toBeNull()
  const user = data.user!
  const initial = await client
    .from("spending_plans")
    .select("user_id")
    .eq("user_id", user.id)
  expect(initial.error).toBeNull()
  test.skip(!!initial.data?.length, "Test account already has a plan")
  const key =
    "sb-" + new URL(supabaseUrl!).hostname.split(".")[0] + "-auth-token"
  await page.goto("/")
  await page.locator('[data-app-ready="true"]').waitFor()
  await page.evaluate(
    ([name, session]) => localStorage.setItem(name, JSON.stringify(session)),
    [key, data.session] as const
  )
  try {
    await page.reload()
    await page.locator('[data-app-ready="true"]').waitFor()
    await expect(
      page.getByText("Signed-in account", { exact: true }).first()
    ).toBeVisible()
    await page.getByRole("button", { name: "Set up spending plan" }).click()
    await page.getByLabel("Current balance").fill("3141592")
    await page.getByRole("button", { name: "Save plan" }).click()
    await expect(page.getByTestId("daily-allowance")).toBeVisible()
    await page.reload()
    await page.locator('[data-app-ready="true"]').waitFor()
    await expect(page.getByTestId("daily-allowance")).toBeVisible()
    const saved = await client
      .from("spending_plans")
      .select("plan")
      .eq("user_id", user.id)
      .single()
    expect(saved.data?.plan).toMatchObject({ funds: 3141592 })
    await page.goto("/profile")
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign out" })
      .click()
    await expect(page.getByText(/Signed out/)).toBeVisible()
    await page.goto("/")
    await page.locator('[data-app-ready="true"]').waitFor()
    await expect(
      page.getByRole("button", { name: "Set up spending plan" })
    ).toBeVisible()
  } finally {
    await client.from("spending_plans").delete().eq("user_id", user.id)
  }
})
