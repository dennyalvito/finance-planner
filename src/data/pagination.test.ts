import { expect, it, vi } from "vitest"
import { loadPages } from "@/data/pagination"

it("loads rows beyond the server cap without dropping the final page", async () => {
  const rows = Array.from({ length: 1201 }, (_, i) => ({ id: String(i) }))
  const read = vi.fn(async (from: number, to: number) => ({
    data: rows.slice(from, Math.min(to + 1, from + 400)),
    count: rows.length,
    error: null,
  }))
  expect(await loadPages(read)).toEqual(rows)
  expect(read.mock.calls.map((args) => args[0])).toEqual([0, 400, 800, 1200])
})
it("rejects partial, overlapping or failed pages", async () => {
  for (const data of [[], [{ id: "a" }], null]) {
    await expect(
      loadPages(async (from) => ({
        data: from ? data : [{ id: "a" }],
        count: 2,
        error: from && !data ? new Error("network") : null,
      }))
    ).rejects.toThrow()
  }
})
