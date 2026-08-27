import { describe, expect, it } from "bun:test";
import { toConnection } from "../../src/pagination";

interface Row {
  id: string;
}

function rows(n: number): Row[] {
  return Array.from({ length: n }, (_, i) => ({ id: `id-${i}` }));
}

describe("toConnection", () => {
  it("reports hasNextPage=false when rows fit within take", () => {
    const result = toConnection(rows(3), 5);
    expect(result.edges).toHaveLength(3);
    expect(result.pageInfo.hasNextPage).toBe(false);
    expect(result.pageInfo.endCursor).toBe("id-2");
  });

  it("reports hasNextPage=true and trims the overfetched row", () => {
    // caller queries with take+1=6 rows to detect a next page
    const result = toConnection(rows(6), 5);
    expect(result.edges).toHaveLength(5);
    expect(result.pageInfo.hasNextPage).toBe(true);
    expect(result.pageInfo.endCursor).toBe("id-4");
  });

  it("handles an empty result set", () => {
    const result = toConnection(rows(0), 5);
    expect(result.edges).toHaveLength(0);
    expect(result.pageInfo.hasNextPage).toBe(false);
    expect(result.pageInfo.endCursor).toBeNull();
  });

  it("maps each row's id as its own cursor", () => {
    const result = toConnection(rows(2), 5);
    expect(result.edges[0]?.cursor).toBe("id-0");
    expect(result.edges[1]?.cursor).toBe("id-1");
  });
});
