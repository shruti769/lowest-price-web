// Keep the same page size and deterministic ordering as the admin catalogue.
export async function productPages(load) {
  const data = [];
  const pageSize = 500;
  for (let start = 0; ; start += pageSize) {
    const page = await load(start, start + pageSize - 1);
    if (page.error) return { data: null, error: page.error };
    data.push(...(page.data ?? []));
    if (!page.data || page.data.length < pageSize) return { data, error: null };
  }
}
