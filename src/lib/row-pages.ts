/** Collect complete lists where dropping a page would lose data, e.g. attachments in an export. */
export async function collectPages<T extends { $id: string }>(
  limit: number,
  fetchPage: (limit: number, cursor?: string) => Promise<{ rows: T[] }>
) {
  const all: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const { rows } = await fetchPage(limit, cursor);
    all.push(...rows);
    if (rows.length < limit) return all;
    const next = rows.at(-1)!.$id;
    if (next === cursor) throw new Error("Pagination did not advance");
    cursor = next;
  }
}
