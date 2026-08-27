import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { PrismaClient } from "@prisma/client";
import { Mutation as CollectionMutation } from "../../src/resolvers/collection";
import { Mutation as DocumentMutation, Query as DocumentQuery } from "../../src/resolvers/document";
import type { Context } from "../../src/context";

// Requires TEST_DATABASE_URL to point at a running Postgres instance with
// migrations applied (docker compose up -d && bun run gendb).
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL } },
});

const ctx = { prisma } as Context;

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  // Cheap full reset between tests; fine at this scale, would move to
  // per-test transactions if the suite grew significantly.
  await prisma.document.deleteMany();
  await prisma.collection.deleteMany();
});

describe("document lifecycle (real Postgres)", () => {
  it("creates a collection, creates a document, moves it, and finds it via search + pagination", async () => {
    const engineering = await CollectionMutation.createCollection(
      null,
      { name: "Engineering", slug: "engineering" },
      ctx
    );
    const archive = await CollectionMutation.createCollection(
      null,
      { name: "Archive", slug: "archive" },
      ctx
    );

    const doc = await DocumentMutation.createDocument(
      null,
      {
        title: "Q3 Infra Postmortem",
        content: "Root cause was a misconfigured connection pool.",
        tags: ["infra", "postmortem"],
        collectionId: engineering.id,
      },
      ctx
    );

    expect(doc.collectionId).toBe(engineering.id);

    const moved = await DocumentMutation.moveDocument(
      null,
      { id: doc.id, collectionId: archive.id },
      ctx
    );
    expect(moved.collectionId).toBe(archive.id);

    // substring search against content, scoped to the new collection
    const results = await DocumentQuery.documents(
      null,
      { collectionId: archive.id, search: "connection pool", take: 10 },
      ctx
    );
    expect(results.edges).toHaveLength(1);
    expect(results.edges[0]?.node.id).toBe(doc.id);
    expect(results.pageInfo.hasNextPage).toBe(false);

    // no longer found under the old collection
    const oldResults = await DocumentQuery.documents(
      null,
      { collectionId: engineering.id, take: 10 },
      ctx
    );
    expect(oldResults.edges).toHaveLength(0);
  });

  it("paginates with cursor + take across multiple documents", async () => {
    const collection = await CollectionMutation.createCollection(
      null,
      { name: "Notes", slug: "notes" },
      ctx
    );

    for (let i = 0; i < 5; i++) {
      await DocumentMutation.createDocument(
        null,
        {
          title: `Note ${i}`,
          content: "body",
          collectionId: collection.id,
        },
        ctx
      );
      // ensure distinct createdAt ordering
      await new Promise((r) => setTimeout(r, 5));
    }

    const firstPage = await DocumentQuery.documents(
      null,
      { collectionId: collection.id, take: 2 },
      ctx
    );
    expect(firstPage.edges).toHaveLength(2);
    expect(firstPage.pageInfo.hasNextPage).toBe(true);

    const secondPage = await DocumentQuery.documents(
      null,
      {
        collectionId: collection.id,
        take: 2,
        cursor: firstPage.pageInfo.endCursor,
      },
      ctx
    );
    expect(secondPage.edges).toHaveLength(2);

    const firstIds = firstPage.edges.map((e) => e.node.id);
    const secondIds = secondPage.edges.map((e) => e.node.id);
    expect(new Set([...firstIds, ...secondIds]).size).toBe(4);
  });

  it("filters by isArchived", async () => {
    const collection = await CollectionMutation.createCollection(
      null,
      { name: "Notes", slug: "notes" },
      ctx
    );
    const doc = await DocumentMutation.createDocument(
      null,
      { title: "Old note", content: "body", collectionId: collection.id },
      ctx
    );
    await prisma.document.update({
      where: { id: doc.id },
      data: { isArchived: true },
    });

    const archived = await DocumentQuery.documents(
      null,
      { collectionId: collection.id, isArchived: true, take: 10 },
      ctx
    );
    expect(archived.edges).toHaveLength(1);

    const active = await DocumentQuery.documents(
      null,
      { collectionId: collection.id, isArchived: false, take: 10 },
      ctx
    );
    expect(active.edges).toHaveLength(0);
  });
});
