import mongoose from "mongoose";

/**
 * Parse and validate a page size limit query parameter.
 * @param {unknown} rawLimit
 * @param {{ defaultLimit?: number, maxLimit?: number }} [options]
 * @returns {{ limit?: number, error?: string }}
 */
export function parseLimit(rawLimit, { defaultLimit = 20, maxLimit = 100 } = {}) {
  if (rawLimit === undefined) {
    return { limit: defaultLimit };
  }
  const parsed = Number(rawLimit);
  if (typeof rawLimit !== "string" || !Number.isInteger(parsed) || parsed < 1 || parsed > maxLimit) {
    return { error: `Limit must be an integer between 1 and ${maxLimit}.` };
  }
  return { limit: parsed };
}

/**
 * Decode an opaque base64url cursor for MongoDB descending (created_at, _id) pagination.
 * @param {unknown} rawCursor
 * @returns {{ filter?: object | null, error?: string }}
 */
export function parseMongoCursor(rawCursor) {
  if (rawCursor === undefined) {
    return { filter: null };
  }
  try {
    if (
      typeof rawCursor !== "string" ||
      rawCursor.length > 512 ||
      !/^[A-Za-z0-9_-]+$/.test(rawCursor)
    ) {
      throw new Error("Malformed cursor");
    }
    const cursor = JSON.parse(Buffer.from(rawCursor, "base64url").toString());
    if (
      !mongoose.isObjectIdOrHexString(cursor.id) ||
      typeof cursor.date !== "string" ||
      !Number.isFinite(Date.parse(cursor.date))
    ) {
      throw new Error("Invalid cursor payload");
    }
    const date = new Date(cursor.date);
    return {
      filter: {
        $or: [
          { created_at: { $lt: date } },
          { created_at: date, _id: { $lt: new mongoose.Types.ObjectId(cursor.id) } },
        ],
      },
    };
  } catch {
    return { error: "Invalid cursor." };
  }
}

/**
 * Encode a MongoDB document's (created_at, _id) pair into an opaque base64url cursor.
 * @param {{ _id: unknown, created_at: Date }} doc
 * @returns {string}
 */
export function encodeMongoCursor(doc) {
  return Buffer.from(
    JSON.stringify({
      id: String(doc._id),
      date: new Date(doc.created_at).toISOString(),
    })
  ).toString("base64url");
}

/**
 * Parse a positive integer cursor for SQL ID-based pagination.
 * @param {unknown} rawCursor
 * @returns {{ cursorId?: number | null, error?: string }}
 */
export function parseNumericCursor(rawCursor) {
  if (rawCursor === undefined) {
    return { cursorId: null };
  }
  const parsed = Number(rawCursor);
  if (typeof rawCursor !== "string" || !Number.isSafeInteger(parsed) || parsed <= 0) {
    return { error: "Invalid cursor." };
  }
  return { cursorId: parsed };
}
