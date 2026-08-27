import type { Context } from "../context";
import { assertNonEmpty, assertValidSlug, badInput, notFound } from "../errors";

export const Query = {
  collections: (_parent: unknown, _args: unknown, { prisma }: Context) =>
    prisma.collection.findMany({ orderBy: { createdAt: "desc" } }),

  collection: async (
    _parent: unknown,
    { id }: { id: string },
    { prisma }: Context
  ) => {
    const collection = await prisma.collection.findUnique({ where: { id } });
    if (!collection) throw notFound("Collection", id);
    return collection;
  },
};

export const Mutation = {
  createCollection: async (
    _parent: unknown,
    { name, slug }: { name: string; slug: string },
    { prisma }: Context
  ) => {
    assertNonEmpty(name, "name");
    assertValidSlug(slug);

    const existing = await prisma.collection.findUnique({ where: { slug } });
    if (existing) {
      throw badInput(`a collection with slug "${slug}" already exists`, "slug");
    }

    return prisma.collection.create({ data: { name, slug } });
  },
};

export const Collection = {
  createdAt: (parent: { createdAt: Date }) => parent.createdAt.toISOString(),

  documents: (parent: { id: string }, _args: unknown, { prisma }: Context) =>
    prisma.document.findMany({
      where: { collectionId: parent.id },
      orderBy: { createdAt: "desc" },
    }),
};
