import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { startCommentsFixture } from "./helpers/commentsFixture.js";

let fixture;
before(async () => { fixture = await startCommentsFixture(); }, { timeout: 30000 });
after(async () => { if (fixture) await fixture.cleanup(); });

async function request({ method = "GET", post = fixture.post, id = "", user, token, body, query = "" } = {}) {
  const response = await fetch(`${fixture.base}/posts/${post._id}/comments${id ? `/${id}` : ""}${query}`, {
    method,
    headers: {
      ...(token || user ? { Authorization: token || fixture.token(user) } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}

test("public listing, authenticated creation, SQL authors, persistence, edit and delete", async () => {
  const login = await fetch(`${fixture.base}/users/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: fixture.owner.username, password: fixture.password }),
  });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  let result = await request();
  assert.equal(result.status, 200);
  assert.equal(result.data.total, 0);
  assert.equal(result.data.viewer_id, null);
  result = await request({ method: "POST", token, body: { text: "  Hello 👋  ", author_id: String(fixture.reader.id) } });
  assert.equal(result.status, 201);
  const comment = result.data.comment;
  assert.equal(comment.text, "Hello 👋");
  assert.equal(comment.author_id, String(fixture.owner.id));
  assert.equal(comment.author.username, fixture.owner.username);
  assert.deepEqual(Object.keys(comment.author).sort(), ["id", "profile_picture_url", "username"]);
  assert.equal(comment.can_edit, true);
  assert.equal(await fixture.connection.collection("comments").countDocuments({ _id: new mongoose.Types.ObjectId(comment._id) }), 1);
  result = await request();
  assert.equal(result.data.comments[0]._id, comment._id);
  assert.equal(result.data.comments[0].can_edit, false);
  const update = await request({ method: "PATCH", id: comment._id, user: fixture.owner, body: { text: "Updated", post_id: String(fixture.otherPost._id) } });
  assert.equal(update.status, 200);
  assert.equal(update.data.comment.text, "Updated");
  assert.equal(update.data.comment.created_at, comment.created_at);
  assert.ok(new Date(update.data.comment.updated_at) > new Date(comment.updated_at));
  assert.equal(update.data.comment.post_id, String(fixture.post._id));
  assert.equal((await request({ method: "DELETE", id: comment._id, user: fixture.owner })).status, 204);
  result = await request();
  assert.equal(result.data.total, 0);
  assert.equal(result.data.comments.length, 0);
  assert.equal((await request({ method: "DELETE", id: comment._id, user: fixture.owner })).status, 404);
});

test("requires a valid active user; rejects malformed and expired tokens", async () => {
  for (const auth of [{}, { token: "invalid" }, { token: fixture.token(fixture.owner, { expiresIn: -1 }) }, { user: { id: 999999, username: "missing" } }, { user: fixture.suspended }]) {
    assert.equal((await request({ method: "POST", ...auth, body: { text: "Denied" } })).status, 401);
  }
  assert.equal((await request({ token: "invalid" })).status, 401);
  assert.equal((await request({ token: fixture.token({ id: "not-an-id" }) })).status, 401);
});

test("validates IDs, text, and pagination without exposing database errors", async () => {
  for (const text of [undefined, null, 1, {}, [], "", " \n\t ", "x".repeat(2201)]) {
    const result = await request({ method: "POST", user: fixture.owner, body: { text } });
    assert.equal(result.status, 400);
  }
  assert.equal((await request({ post: { _id: "bad-id" } })).status, 400);
  assert.equal((await request({ post: { _id: new mongoose.Types.ObjectId() } })).status, 404);
  for (const query of ["?limit=0", "?limit=101", "?limit=1.5", "?limit=bad", "?limit=1&limit=2", "?cursor=bad", "?cursor=", "?cursor=null"]) {
    assert.equal((await request({ query })).status, 400, query);
  }
  assert.equal((await request({ method: "PATCH", id: "bad", user: fixture.owner, body: { text: "text" } })).status, 400);
  const result = await request({ method: "POST", user: fixture.owner, body: { text: "x".repeat(2200) } });
  assert.equal(result.status, 201);
  assert.equal((await request({ method: "PATCH", id: result.data.comment._id, user: fixture.owner, body: { text: " " } })).status, 400);
  await request({ method: "DELETE", id: result.data.comment._id, user: fixture.owner });
});

test("ownership and parent post are checked on every mutation", async () => {
  const { data } = await request({ method: "POST", user: fixture.reader, body: { text: "Reader comment" } });
  for (const user of [fixture.owner, fixture.privateOwner]) {
    for (const method of ["PATCH", "DELETE"]) {
      assert.equal((await request({ method, id: data.comment._id, user, body: { text: "Unauthorized" } })).status, 403);
    }
  }
  assert.equal((await request({ method: "PATCH", id: data.comment._id, post: fixture.otherPost, user: fixture.reader, body: { text: "Wrong post" } })).status, 404);
  await request({ method: "DELETE", id: data.comment._id, user: fixture.reader });
});

test("private posts require ownership or an accepted follow, including mutations", async () => {
  const post = fixture.privatePost;
  assert.equal((await request({ post })).status, 404);
  assert.equal((await request({ post, user: fixture.reader })).status, 404);
  assert.equal((await request({ post, user: fixture.privateOwner })).status, 200);
  const follow = { follower_id: String(fixture.reader.id), following_id: String(fixture.privateOwner.id), status: "pending" };
  const { insertedId } = await fixture.connection.collection("follows").insertOne(follow);
  assert.equal((await request({ post, user: fixture.reader })).status, 404);
  await fixture.connection.collection("follows").updateOne({ _id: insertedId }, { $set: { status: "accepted" } });
  assert.equal((await request({ post, user: fixture.reader })).status, 200);
  const result = await request({ post, method: "POST", user: fixture.reader, body: { text: "Private comment" } });
  assert.equal(result.status, 201);
  await fixture.connection.collection("follows").deleteOne({ _id: insertedId });
  for (const method of ["PATCH", "DELETE"]) {
    assert.equal((await request({ post, method, id: result.data.comment._id, user: fixture.reader, body: { text: "No access" } })).status, 404);
  }
});

test("deleted posts hide existing comments and reject further changes", async () => {
  const post = fixture.otherPost;
  const result = await request({ post, method: "POST", user: fixture.owner, body: { text: "Before deletion" } });
  await fixture.connection.collection("posts").updateOne({ _id: post._id }, { $set: { is_deleted: true } });
  for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
    assert.equal((await request({ post, method, id: ["PATCH", "DELETE"].includes(method) ? result.data.comment._id : "", user: fixture.owner, ...(method !== "GET" ? { body: { text: "After deletion" } } : {}) })).status, 404);
  }
});

test("cursor pagination handles timestamp ties, new comments, and missing authors", async () => {
  const date = new Date("2026-01-01T00:00:00.000Z");
  const rows = Array.from({ length: 5 }, (_, index) => ({
    _id: new mongoose.Types.ObjectId(), post_id: fixture.post._id,
    author_id: index === 0 ? "99999" : String(fixture.owner.id),
    text: `Page comment ${index}`, created_at: date, updated_at: date,
  }));
  await fixture.connection.collection("comments").insertMany(rows);
  const first = await request({ query: "?limit=2" });
  assert.equal(first.data.total, 5);
  const added = await request({ method: "POST", user: fixture.owner, body: { text: "Newer comment" } });
  const found = [...first.data.comments];
  let cursor = first.data.next_cursor;
  while (cursor) {
    const page = await request({ query: `?limit=2&cursor=${cursor}` });
    assert.equal(page.status, 200);
    found.push(...page.data.comments); cursor = page.data.next_cursor;
  }
  assert.deepEqual(found.map((item) => item._id), rows.map((row) => String(row._id)).reverse());
  assert.equal(found.at(-1).author, null);
  assert.equal((await request()).data.total, 6);
  await request({ method: "DELETE", id: added.data.comment._id, user: fixture.owner });
  await fixture.connection.collection("comments").deleteMany({ _id: { $in: rows.map((row) => row._id) } });
});
