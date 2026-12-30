import { expect, test } from "@playwright/test"

test("reviews a local receipt and flags a matching payment screenshot", async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/transactions")
  await page.locator('[data-app-ready="true"]').waitFor()
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true })
  const scan = async (kind: "receipt" | "screenshot", lines: string[]) => {
    await page.getByTestId("add-transaction-mobile").click()
    await button("Scan receipt or screenshot").click()
    const image = await page.evaluate((rows) => {
      const canvas = document.createElement("canvas")
      canvas.width = 680
      canvas.height = 460
      const context = canvas.getContext("2d")!
      context.fillStyle = "white"
      context.fillRect(0, 0, 680, 460)
      context.fillStyle = "black"
      context.font = "34px Arial"
      rows.forEach((row, i) => context.fillText(row, 48, 60 + i * 55))
      return canvas.toDataURL().split(",")[1]
    }, lines)
    const picker = page.waitForEvent("filechooser")
    await button("Choose " + kind).click()
    await (
      await picker
    ).setFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: Buffer.from(image, "base64"),
    })
    await expect(
      page.getByText("Review transaction", { exact: true })
    ).toBeVisible({ timeout: 65000 })
    await expect(page.locator("#transaction-amount")).toHaveValue("47.000")
    await expect(page.locator("#transaction-date")).toHaveValue("2026-07-21")
  }
  await scan("receipt", [
    "KOPI PAGI",
    "21/07/2026",
    "Kopi susu       35.000",
    "Roti                 12.000",
    "TOTAL Rp 47.000",
    "Tunai Rp 50.000",
    "Kembali Rp 3.000",
  ])
  await expect(page.locator("#transaction-merchant")).toHaveValue("KOPI PAGI")
  await expect(page.getByText("0 transactions", { exact: true })).toBeAttached()
  await page.locator("#transaction-merchant").fill("Kopi Pagi")
  await button("Save transaction").click()
  await expect(page.getByText("Kopi Pagi", { exact: true })).toBeVisible()
  await scan("screenshot", [
    "TRANSFER BERHASIL",
    "Penerima: Sari",
    "21/07/2026",
    "Total Rp 47.000",
  ])
  await expect(page.locator("#transaction-merchant")).toHaveValue("Sari")
  await expect(button("Save anyway")).toBeVisible()
  await page.locator("#transaction-amount").fill("45000")
  await expect(button("Save transaction")).toBeEnabled()
})
