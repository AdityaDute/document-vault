# Document Vault — GraphQL API

A small GraphQL backend for organizing documents into collections. Built with
Bun, TypeScript (strict, no `any` in source), GraphQL Yoga (schema-first),
PostgreSQL, and Prisma.

## Setup

```bash
docker compose up -d && bun install && bun run gendb && bun run dev
```

That starts Postgres, installs dependencies, generates the Prisma client and
runs the initial migration, then starts the API at
`http://localhost:4000/graphql`.

Copy `.env.example` to `.env` first if you want to change the default
connection string or port — the defaults match `docker-compose.yml` out of
the box.

## Scripts

| Script                    | What it does                                      |
| -------------------------- | -------------------------------------------------- |
| `bun run dev`               | Start the API with hot reload                       |
| `bun run start`             | Start the API (no hot reload)                       |
| `bun run gendb`             | `prisma generate` + `prisma migrate dev`            |
| `bun run test`              | Run the full test suite (unit + integration)        |
| `bun run test:unit`         | Unit tests only — mocked Prisma, no DB required     |
| `bun run test:integration`  | Integration tests — needs a running test database   |
| `bun run typecheck`         | `tsc --noEmit`                                      |
| `bun run lint`              | ESLint over `src` and `tests`                       |
| `bun run sanity`            | lint + typecheck + unit tests, one command          |

For the integration suite, create a second local database (or reuse the one
in `docker-compose.yml`) and point `TEST_DATABASE_URL` at it — see
`.env.example`.

## Design notes

- **Schema-first**: `schema.graphql` is the single source of truth; resolvers
  in `src/resolvers/` implement it. No code-first/decorator magic.
- **Cursor pagination**: `documents(take, cursor)` overfetches by one row
  (`take + 1`) to compute `hasNextPage` cheaply, then trims. See
  `src/pagination.ts` — it's pure and unit-tested in isolation from Prisma.
- **Validation**: empty titles/content and malformed slugs are rejected in
  `src/errors.ts` before touching the database, always as a `GraphQLError`
  with an `extensions.code` (`BAD_USER_INPUT` / `NOT_FOUND`) rather than an
  unhandled 500.
- **Resolvers are Prisma-agnostic at the type level**: they only ever
  `import type { PrismaClient }`, so the real generated client is never
  required to unit-test resolver logic — tests inject a plain mock object
  that satisfies the shape they use.
- **`collection(id)`** throws `NOT_FOUND` rather than returning `null` for a
  missing id, for consistency with how missing ids are handled everywhere
  else in the API (mutations referencing a bad `collectionId`/document `id`).

## Tradeoffs & what I skipped

- **No DataLoader** for the `Collection.documents` / `Document.collection`
  field resolvers. At this scale (a take-home, not a high-traffic API) the
  extra N+1 batching layer would be premature; if collections started
  returning hundreds of documents per request routinely, that's the first
  thing I'd add.
- **`createdAt` is a plain ISO `String`**, not a custom `DateTime` scalar.
  Simpler for this scope; a custom scalar would be the natural next step if
  clients need date arithmetic on the GraphQL side.
- **Integration tests reset state with `deleteMany()` between tests**, not
  per-test transactions. Fine at this suite's size; I'd move to
  transaction-per-test if it grew much larger.
- **Explicitly not built** (per the assignment's scope): authentication,
  RBAC/permissions, GraphQL Federation, Redis/caching, deployment config.
- **How I'd extend this**: auth would slot in as a `context()` factory change
  (decode a token, attach a `user` to `Context`, check it in resolvers or a
  thin middleware) without touching the schema shape. Federation would mean
  splitting `Collection` and `Document` into separate subgraphs behind a
  gateway — the current schema is already type-per-concern, so the split is
  mostly mechanical. Caching would sit in front of `documents`/`collections`
  reads, keyed on the filter args.
