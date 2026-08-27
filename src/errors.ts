import { GraphQLError } from "graphql";

/** Lowercase alphanumeric segments separated by single hyphens. No leading/trailing/double hyphens. */
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function badInput(message: string, field?: string): GraphQLError {
  return new GraphQLError(message, {
    extensions: { code: "BAD_USER_INPUT", ...(field && { field }) },
  });
}

export function notFound(entity: string, id: string): GraphQLError {
  return new GraphQLError(`${entity} with id "${id}" not found`, {
    extensions: { code: "NOT_FOUND", entity, id },
  });
}

export function assertNonEmpty(value: string, field: string): void {
  if (!value || !value.trim()) {
    throw badInput(`${field} cannot be empty`, field);
  }
}

export function assertValidSlug(slug: string): void {
  if (!SLUG_PATTERN.test(slug)) {
    throw badInput(
      "slug must be lowercase alphanumeric segments separated by single hyphens (e.g. 'my-collection')",
      "slug"
    );
  }
}

export function assertValidTake(take: number): void {
  if (!Number.isInteger(take) || take < 1 || take > 100) {
    throw badInput("take must be an integer between 1 and 100", "take");
  }
}
