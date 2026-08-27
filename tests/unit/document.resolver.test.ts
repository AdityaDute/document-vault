import { describe, expect, it, mock } from "bun:test";
import { GraphQLError } from "graphql";
import { Document, Mutation, Query } from "../../src/resolvers/document";
import type { Context } from "../../src/context";

function makeContext(overrides: Record<string, unknown> = {}): Context {
  const prisma = {
    document: {
      findMany: mock(async () => []),
      findUnique: mock(async () => null),
      findUniqueOrThrow: mock(async () => ({ id: "col-1" })),
      create: mock(async (args: any) => ({ id: "doc-1", ...args.data })),
      update: mock(async (args: any) => ({ id: args.where.id, ...args.data })),
      delete: mock(async () => ({})),
      ...((overrides.document as object) ?? {}),
    },
    collection: {
      findUnique: mock(async () => ({ id: "col-1" })),
      ...((overrides.collection as object) ?? {}),
    },
  };
  return { prisma } as unknown as Context;
}

describe("Query.documents", () => {
  it("rejects an out-of-range take", async () => {
    const ctx = makeContext();
    await expect(
      Query.documents(null, { take: 0 }, ctx)
    ).rejects.toThrow(GraphQLError);
  });

  it("overfetches by one row to compute hasNextPage", async () => {
    const findMany = mock(async (_args: any) => []);
    const ctx = makeContext({ document: { findMany } });
    await Query.documents(null, { take: 10 }, ctx);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 11 })
    );
  });

  it("builds an OR clause across title/content for search", async () => {
    const findMany = mock(async (_args: any) => []);
    const ctx = makeContext({ document: { findMany } });
    await Query.documents(null, { take: 10, search: "invoice" }, ctx);
    const callArgs = findMany.mock.calls[0]?.[0];
    expect(callArgs.where.OR).toHaveLength(2);
  });

  it("filters by collectionId and isArchived when provided", async () => {
    const findMany = mock(async (_args: any) => []);
    const ctx = makeContext({ document: { findMany } });
    await Query.documents(
      null,
      { take: 10, collectionId: "col-1", isArchived: true },
      ctx
    );
    const callArgs = findMany.mock.calls[0]?.[0];
    expect(callArgs.where.collectionId).toBe("col-1");
    expect(callArgs.where.isArchived).toBe(true);
  });
});

describe("Mutation.createDocument", () => {
  it("rejects an empty title", async () => {
    const ctx = makeContext();
    await expect(
      Mutation.createDocument(
        null,
        { title: "", content: "body", collectionId: "col-1" },
        ctx
      )
    ).rejects.toThrow(GraphQLError);
  });

  it("rejects an empty content", async () => {
    const ctx = makeContext();
    await expect(
      Mutation.createDocument(
        null,
        { title: "Title", content: "  ", collectionId: "col-1" },
        ctx
      )
    ).rejects.toThrow(GraphQLError);
  });

  it("throws NOT_FOUND when the target collection doesn't exist", async () => {
    const ctx = makeContext({ collection: { findUnique: mock(async () => null) } });
    await expect(
      Mutation.createDocument(
        null,
        { title: "Title", content: "Body", collectionId: "missing" },
        ctx
      )
    ).rejects.toThrow(GraphQLError);
  });

  it("creates a document with valid input, defaulting tags to []", async () => {
    const ctx = makeContext();
    const result = await Mutation.createDocument(
      null,
      { title: "Title", content: "Body", collectionId: "col-1" },
      ctx
    );
    expect(result).toMatchObject({ title: "Title", content: "Body", tags: [] });
  });
});

describe("Mutation.updateDocument", () => {
  it("throws NOT_FOUND for a missing document", async () => {
    const ctx = makeContext();
    await expect(
      Mutation.updateDocument(null, { id: "missing", title: "New" }, ctx)
    ).rejects.toThrow(GraphQLError);
  });

  it("rejects clearing the title to empty", async () => {
    const ctx = makeContext({
      document: { findUnique: mock(async () => ({ id: "doc-1" })) },
    });
    await expect(
      Mutation.updateDocument(null, { id: "doc-1", title: "" }, ctx)
    ).rejects.toThrow(GraphQLError);
  });

  it("only updates the fields provided", async () => {
    const update = mock(async (args: any) => ({ id: args.where.id, ...args.data }));
    const ctx = makeContext({
      document: {
        findUnique: mock(async () => ({ id: "doc-1" })),
        update,
      },
    });
    await Mutation.updateDocument(null, { id: "doc-1", title: "New title" }, ctx);
    expect(update.mock.calls[0]?.[0].data).toEqual({ title: "New title" });
  });
});

describe("Mutation.deleteDocument", () => {
  it("throws NOT_FOUND for a missing document", async () => {
    const ctx = makeContext();
    await expect(Mutation.deleteDocument(null, { id: "missing" }, ctx)).rejects.toThrow(
      GraphQLError
    );
  });

  it("returns true after deleting an existing document", async () => {
    const ctx = makeContext({
      document: { findUnique: mock(async () => ({ id: "doc-1" })) },
    });
    const result = await Mutation.deleteDocument(null, { id: "doc-1" }, ctx);
    expect(result).toBe(true);
  });
});

describe("Mutation.moveDocument", () => {
  it("throws NOT_FOUND when the document doesn't exist", async () => {
    const ctx = makeContext();
    await expect(
      Mutation.moveDocument(null, { id: "missing", collectionId: "col-1" }, ctx)
    ).rejects.toThrow(GraphQLError);
  });

  it("throws NOT_FOUND when the target collection doesn't exist", async () => {
    const ctx = makeContext({
      document: { findUnique: mock(async () => ({ id: "doc-1" })) },
      collection: { findUnique: mock(async () => null) },
    });
    await expect(
      Mutation.moveDocument(null, { id: "doc-1", collectionId: "missing" }, ctx)
    ).rejects.toThrow(GraphQLError);
  });

  it("updates the document's collectionId when both exist", async () => {
    const update = mock(async (args: any) => ({ id: args.where.id, ...args.data }));
    const ctx = makeContext({
      document: {
        findUnique: mock(async () => ({ id: "doc-1" })),
        update,
      },
      collection: { findUnique: mock(async () => ({ id: "col-2" })) },
    });
    const result = await Mutation.moveDocument(
      null,
      { id: "doc-1", collectionId: "col-2" },
      ctx
    );
    expect(result).toMatchObject({ collectionId: "col-2" });
  });
});

describe("Document.createdAt", () => {
  it("serializes a Date to an ISO string", () => {
    const iso = Document.createdAt({
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    expect(iso).toBe("2026-01-01T00:00:00.000Z");
  });
});
