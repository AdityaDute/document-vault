import { describe, expect, it } from "bun:test";
import { GraphQLError } from "graphql";
import {
  assertNonEmpty,
  assertValidSlug,
  assertValidTake,
  notFound,
} from "../../src/errors";

describe("assertNonEmpty", () => {
  it("throws on empty string", () => {
    expect(() => assertNonEmpty("", "title")).toThrow(GraphQLError);
  });

  it("throws on whitespace-only string", () => {
    expect(() => assertNonEmpty("   ", "title")).toThrow(GraphQLError);
  });

  it("does not throw on a non-empty string", () => {
    expect(() => assertNonEmpty("Hello", "title")).not.toThrow();
  });

  it("sets BAD_USER_INPUT extension code", () => {
    try {
      assertNonEmpty("", "title");
      throw new Error("expected assertNonEmpty to throw");
    } catch (err) {
      expect(err).toBeInstanceOf(GraphQLError);
      expect((err as GraphQLError).extensions.code).toBe("BAD_USER_INPUT");
    }
  });
});

describe("assertValidSlug", () => {
  it.each([
    ["my-collection", true],
    ["a", true],
    ["a1-b2-c3", true],
    ["My-Collection", false],
    ["my_collection", false],
    ["-leading", false],
    ["trailing-", false],
    ["double--hyphen", false],
    ["", false],
  ])("validates %s as %s", (slug, valid) => {
    if (valid) {
      expect(() => assertValidSlug(slug)).not.toThrow();
    } else {
      expect(() => assertValidSlug(slug)).toThrow(GraphQLError);
    }
  });
});

describe("assertValidTake", () => {
  it("accepts values within range", () => {
    expect(() => assertValidTake(1)).not.toThrow();
    expect(() => assertValidTake(100)).not.toThrow();
  });

  it("rejects zero, negative, non-integer, and over-limit values", () => {
    expect(() => assertValidTake(0)).toThrow(GraphQLError);
    expect(() => assertValidTake(-1)).toThrow(GraphQLError);
    expect(() => assertValidTake(1.5)).toThrow(GraphQLError);
    expect(() => assertValidTake(101)).toThrow(GraphQLError);
  });
});

describe("notFound", () => {
  it("produces a GraphQLError with NOT_FOUND code and useful message", () => {
    const err = notFound("Document", "abc123");
    expect(err).toBeInstanceOf(GraphQLError);
    expect(err.extensions.code).toBe("NOT_FOUND");
    expect(err.message).toContain("abc123");
  });
});
