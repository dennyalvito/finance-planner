import { test, expect } from "@playwright/test"
import { readFile } from "node:fs/promises"

test("searches a saved merchant and exports only the active ledger", async ({
  page,
}) => {
  await page.goto("/transactions")
  await page.locator('[data-app-ready="true"]').waitFor()
  await page.getByTestId("add-transaction-desktop").click()
  await page.getByLabel("Amount in IDR").fill("47000")
  await page.getByLabel("Store or person", { exact: true }).fill("Maple Cafe")
  await page.getByLabel("Note", { exact: true }).fill("=SUM(1,2)")
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add transaction" })
    .click()
  await expect(page.getByText("Maple Cafe")).toBeVisible()
  await page.reload()
  const input = page.getByRole("searchbox", { name: "Search transactions" })
  await input.fill("maple")
  await expect(page.getByText("Maple Cafe")).toBeVisible()
  await page.getByRole("button", { name: "Hide amounts" }).click()
  await expect(input).toHaveValue("maple")
  await expect(page.getByText("Maple Cafe")).toBeVisible()
  await expect(page.getByTestId("transaction-summary")).toContainText("••••")
  await expect(page.getByTestId("route-stage")).not.toContainText("47.000")
  await expect(page.locator('[title*="47.000"]')).toHaveCount(0)
  await page.getByRole("button", { name: "Show amounts" }).click()
  await input.fill("Rp 47.000")
  await expect(page.getByText("Maple Cafe")).toBeVisible()
  await input.fill("other store")
  await expect(page.getByText("No transactions match")).toBeVisible()
  await page.getByRole("button", { name: "Reset filters" }).click()
  await expect(input).toHaveValue("")
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto("/preferences")
  await page.locator('[data-app-ready="true"]').waitFor()
  for (const name of ["Transactions CSV", "Transactions & budgets (JSON)"]) {
    const wait = page.waitForEvent("download")
    await page.getByRole("button", { name }).click()
    const contents = await readFile(await (await wait).path(), "utf8")
    if (name.includes("CSV")) expect(contents).toContain(`"'=SUM(1,2)"`)
    else
      expect(JSON.parse(contents)).toMatchObject({
        currency: "IDR",
        transactions: [
          { merchant: "Maple Cafe", amount: 47000, source: "manual" },
        ],
      })
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true)
})
