import { describe, expect, it, mock } from "bun:test";
import { GraphQLError } from "graphql";
import { Collection, Mutation, Query } from "../../src/resolvers/collection";
import type { Context } from "../../src/context";

function makeContext(overrides: Record<string, unknown> = {}): Context {
  const prisma = {
    collection: {
      findMany: mock(async () => []),
      findUnique: mock(async () => null),
      create: mock(async (args: any) => ({
        id: "col-1",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        ...args.data,
      })),
      ...((overrides.collection as object) ?? {}),
    },
    document: {
      findMany: mock(async () => []),
      ...((overrides.document as object) ?? {}),
    },
  };
  return { prisma } as unknown as Context;
}

describe("Query.collections", () => {
  it("returns whatever prisma.collection.findMany resolves", async () => {
    const rows = [{ id: "1" }, { id: "2" }];
    const ctx = makeContext({ collection: { findMany: mock(async () => rows) } });
    const result = await Query.collections(null, {}, ctx);
    expect(result).toBe(rows);
  });
});

describe("Query.collection", () => {
  it("returns the collection when found", async () => {
    const row = { id: "col-1", name: "Notes" };
    const ctx = makeContext({ collection: { findUnique: mock(async () => row) } });
    const result = await Query.collection(null, { id: "col-1" }, ctx);
    expect(result).toBe(row);
  });

  it("throws NOT_FOUND when missing", async () => {
    const ctx = makeContext();
    await expect(Query.collection(null, { id: "missing" }, ctx)).rejects.toThrow(
      GraphQLError
    );
  });
});

describe("Mutation.createCollection", () => {
  it("rejects an empty name", async () => {
    const ctx = makeContext();
    await expect(
      Mutation.createCollection(null, { name: "", slug: "notes" }, ctx)
    ).rejects.toThrow(GraphQLError);
  });

  it("rejects a malformed slug", async () => {
    const ctx = makeContext();
    await expect(
      Mutation.createCollection(null, { name: "Notes", slug: "Not Valid" }, ctx)
    ).rejects.toThrow(GraphQLError);
  });

  it("rejects a duplicate slug", async () => {
    const ctx = makeContext({
      collection: { findUnique: mock(async () => ({ id: "existing" })) },
    });
    await expect(
      Mutation.createCollection(null, { name: "Notes", slug: "notes" }, ctx)
    ).rejects.toThrow(GraphQLError);
  });

  it("creates a collection with valid input", async () => {
    const ctx = makeContext();
    const result = await Mutation.createCollection(
      null,
      { name: "Notes", slug: "notes" },
      ctx
    );
    expect(result).toMatchObject({ name: "Notes", slug: "notes" });
    expect(ctx.prisma.collection.create).toHaveBeenCalled();
  });
});

describe("Collection.createdAt", () => {
  it("serializes a Date to an ISO string", () => {
    const iso = Collection.createdAt({
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    expect(iso).toBe("2026-01-01T00:00:00.000Z");
  });
});

describe("Collection.documents", () => {
  it("queries documents scoped to the parent collection", async () => {
    const findMany = mock(async () => []);
    const ctx = makeContext({ document: { findMany } });
    await Collection.documents({ id: "col-1" }, {}, ctx);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { collectionId: "col-1" } })
    );
  });
});
