import type { Context } from "../context";
import { assertNonEmpty, assertValidTake, notFound } from "../errors";
import { toConnection } from "../pagination";

interface DocumentsArgs {
  collectionId?: string | null;
  search?: string | null;
  isArchived?: boolean | null;
  take: number;
  cursor?: string | null;
}

export const Query = {
  documents: async (
    _parent: unknown,
    { collectionId, search, isArchived, take, cursor }: DocumentsArgs,
    { prisma }: Context
  ) => {
    assertValidTake(take);

    const rows = await prisma.document.findMany({
      take: take + 1,
      ...(cursor && { skip: 1, cursor: { id: cursor } }),
      where: {
        ...(collectionId && { collectionId }),
        ...(typeof isArchived === "boolean" && { isArchived }),
        ...(search && {
          OR: [
            { title: { contains: search, mode: "insensitive" as const } },
            { content: { contains: search, mode: "insensitive" as const } },
          ],
        }),
      },
      orderBy: { createdAt: "desc" },
    });

    return toConnection(rows, take);
  },
};

export const Mutation = {
  createDocument: async (
    _parent: unknown,
    args: {
      title: string;
      content: string;
      tags?: string[] | null;
      collectionId: string;
    },
    { prisma }: Context
  ) => {
    const { title, content, tags, collectionId } = args;
    assertNonEmpty(title, "title");
    assertNonEmpty(content, "content");

    const collection = await prisma.collection.findUnique({
      where: { id: collectionId },
    });
    if (!collection) throw notFound("Collection", collectionId);

    return prisma.document.create({
      data: { title, content, tags: tags ?? [], collectionId },
    });
  },

  updateDocument: async (
    _parent: unknown,
    args: {
      id: string;
      title?: string | null;
      content?: string | null;
      tags?: string[] | null;
    },
    { prisma }: Context
  ) => {
    const { id, title, content, tags } = args;

    const existing = await prisma.document.findUnique({ where: { id } });
    if (!existing) throw notFound("Document", id);

    if (title !== undefined && title !== null) assertNonEmpty(title, "title");
    if (content !== undefined && content !== null)
      assertNonEmpty(content, "content");

    return prisma.document.update({
      where: { id },
      data: {
        ...(title != null && { title }),
        ...(content != null && { content }),
        ...(tags != null && { tags }),
      },
    });
  },

  deleteDocument: async (
    _parent: unknown,
    { id }: { id: string },
    { prisma }: Context
  ) => {
    const existing = await prisma.document.findUnique({ where: { id } });
    if (!existing) throw notFound("Document", id);

    await prisma.document.delete({ where: { id } });
    return true;
  },

  moveDocument: async (
    _parent: unknown,
    { id, collectionId }: { id: string; collectionId: string },
    { prisma }: Context
  ) => {
    const [doc, collection] = await Promise.all([
      prisma.document.findUnique({ where: { id } }),
      prisma.collection.findUnique({ where: { id: collectionId } }),
    ]);
    if (!doc) throw notFound("Document", id);
    if (!collection) throw notFound("Collection", collectionId);

    return prisma.document.update({
      where: { id },
      data: { collectionId },
    });
  },
};

export const Document = {
  createdAt: (parent: { createdAt: Date }) => parent.createdAt.toISOString(),

  collection: (
    parent: { collectionId: string },
    _args: unknown,
    { prisma }: Context
  ) =>
    prisma.collection.findUniqueOrThrow({
      where: { id: parent.collectionId },
    }),
};
