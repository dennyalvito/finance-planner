import { test, expect } from "@playwright/test"

for (const mobile of [false, true]) {
  test(
    "drag a custom period on " + (mobile ? "touch" : "desktop"),
    async ({ browser }) => {
      const page = await browser.newPage({
        hasTouch: mobile,
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1440, height: 900 },
      })
      await page.clock.setFixedTime(new Date("2026-07-24T10:00:00Z"))
      await page.goto(mobile ? "/" : "/transactions")
      await page.locator('[data-app-ready="true"]').waitFor()
      const filter = page.getByRole("button", {
        name: mobile
          ? /Change period, currently/
          : /Filter transaction date, currently/,
      })
      await filter.click()
      await page.getByRole("radio", { name: "Custom" }).click()
      await page.getByRole("button", { name: /from date, currently/ }).click()
      const dialog = page.getByTestId("period-date-dialog")
      await expect(dialog).toBeVisible()
      const cell = (day: number) =>
        dialog.locator('button[data-date="2026-07-' + day + '"]')
      await expect(cell(28)).toBeDisabled()
      await cell(10).hover({ trial: true })
      const point = async (day: number) => {
        const box = (await cell(day).boundingBox())!
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      }
      const start = await point(mobile ? 20 : 10)
      const end = await point(mobile ? 10 : 20)
      if (mobile) {
        const session = await page.context().newCDPSession(page)
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [start],
        })
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [end],
        })
        await expect(cell(15)).toHaveAttribute("data-range-middle", "true")
        await session.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        })
      } else {
        await page.mouse.move(start.x, start.y)
        await page.mouse.down()
        await page.mouse.move(end.x, end.y, { steps: 8 })
        await expect(cell(15)).toHaveAttribute("data-range-middle", "true")
        await page.mouse.up()
      }
      await expect(dialog).toBeHidden()
      await page
        .getByRole("button", {
          name: mobile ? "Apply custom period" : "Apply date range",
        })
        .click()
      await expect(filter).toContainText(/10 Jul.*20 Jul/)
      await page.close()
    }
  )
}
