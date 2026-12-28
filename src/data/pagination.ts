// The API may cap pages below our requested size. Use the server's exact
// count and advance by the returned size, never by the requested size.
export async function loadPages<T extends { id: string }>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{
    data: T[] | null
    count: number | null
    error: unknown
  }>
): Promise<T[]> {
  const rows: T[] = []
  const ids = new Set<string>()
  let expected: number | undefined
  do {
    const { data, count, error } = await fetchPage(
      rows.length,
      rows.length + 499
    )
    if (error) throw error
    if (
      !data ||
      count === null ||
      (expected !== undefined && count !== expected) ||
      (!data.length && rows.length < count)
    )
      throw new Error("Ledger changed during load.")
    expected = count
    for (const row of data) {
      if (ids.has(row.id)) throw new Error("Ledger changed during load.")
      ids.add(row.id)
      rows.push(row)
    }
  } while (rows.length < expected)
  return rows
}
