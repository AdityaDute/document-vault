import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createSchema, createYoga } from "graphql-yoga";
import { prisma } from "./db";
import { resolvers } from "./resolvers";
import type { Context } from "./context";

const typeDefs = readFileSync(
  join(import.meta.dir, "..", "schema.graphql"),
  "utf-8"
);

const schema = createSchema<Context>({ typeDefs, resolvers });

const yoga = createYoga<Context>({
  schema,
  context: (): Context => ({ prisma }),
});

const port = Number(process.env.PORT ?? 4000);

Bun.serve({
  port,
  fetch: (request: Request) => yoga.fetch(request),
});

console.log(`Document Vault GraphQL API ready at http://localhost:${port}/graphql`);
