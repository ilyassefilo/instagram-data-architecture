import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  encodeMongoCursor,
  parseLimit,
  parseMongoCursor,
  parseNumericCursor,
} from "../src/utils/pagination.js";

test("parseLimit defaults to 20 and validates bounds", () => {
  assert.deepEqual(parseLimit(undefined), { limit: 20 });
  assert.deepEqual(parseLimit("50"), { limit: 50 });
  assert.ok(parseLimit("0").error);
  assert.ok(parseLimit("101").error);
  assert.ok(parseLimit("abc").error);
  assert.ok(parseLimit("12.5").error);
});

test("encodeMongoCursor and parseMongoCursor round-trip cleanly", () => {
  const id = new mongoose.Types.ObjectId();
  const created_at = new Date("2026-01-01T12:00:00.000Z");
  const cursor = encodeMongoCursor({ _id: id, created_at });

  const parsed = parseMongoCursor(cursor);
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.filter.$or.length, 2);
  assert.equal(parsed.filter.$or[0].created_at.$lt.toISOString(), created_at.toISOString());
  assert.equal(String(parsed.filter.$or[1]._id.$lt), String(id));
});

test("parseMongoCursor rejects malformed cursors", () => {
  assert.deepEqual(parseMongoCursor(undefined), { filter: null });
  assert.ok(parseMongoCursor("not!valid!cursor").error);
  assert.ok(parseMongoCursor(Buffer.from(JSON.stringify({ id: "bad", date: "2026-01-01" })).toString("base64url")).error);
});

test("parseNumericCursor validates positive integers", () => {
  assert.deepEqual(parseNumericCursor(undefined), { cursorId: null });
  assert.deepEqual(parseNumericCursor("42"), { cursorId: 42 });
  assert.ok(parseNumericCursor("0").error);
  assert.ok(parseNumericCursor("-5").error);
  assert.ok(parseNumericCursor("abc").error);
});
