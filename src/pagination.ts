export interface Connection<T> {
  edges: { node: T; cursor: string }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

/**
 * Turns an "overfetched" row set (take + 1 rows) into a cursor connection.
 * Callers should query with `take: take + 1` and pass the raw rows here.
 */
export function toConnection<T extends { id: string }>(
  rows: T[],
  take: number
): Connection<T> {
  const hasNextPage = rows.length > take;
  const items = hasNextPage ? rows.slice(0, take) : rows;

  return {
    edges: items.map((node) => ({ node, cursor: node.id })),
    pageInfo: {
      hasNextPage,
      endCursor: items.length > 0 ? items[items.length - 1]!.id : null,
    },
  };
}
