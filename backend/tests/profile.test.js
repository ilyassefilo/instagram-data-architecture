import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { startCommentsFixture } from "./helpers/commentsFixture.js";

let f;
before(
  async () => {
    f = await startCommentsFixture();
  },
  { timeout: 30000 },
);
after(async () => {
  if (f) await f.cleanup();
});
async function request(path, { user, token, body, method = "GET" } = {}) {
  const response = await fetch(`${f.base}${path}`, {
    method,
    headers: {
      ...(user || token
        ? { Authorization: token || `Bearer ${f.token(user)}` }
        : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return {
    status: response.status,
    data: response.status === 204 ? null : await response.json(),
  };
}

test("registration validates inputs, hashes credentials, normalizes email/phone and rejects duplicates", async () => {
  assert.equal(
    (await request("/users", { method: "POST", body: {} })).status,
    400,
  );
  const body = {
    username: "profile_test",
    email: " Profile@Test.example ",
    phone_number: "+212 612-345678",
    password: "Profile-test-123!",
  };
  const created = await request("/users", { method: "POST", body });
  assert.equal(created.status, 201);
  const credentials = await f.prisma.loginCredentials.findUnique({
    where: { user_id: created.data.userId },
  });
  assert.equal(credentials.email, "profile@test.example");
  assert.equal(credentials.phone_number, "+212612345678");
  assert.notEqual(credentials.password, body.password);
  assert.equal((await request("/users", { method: "POST", body })).status, 409);
  for (const username of ["profile_test"]) {
    const result = await request("/users/login", {
      method: "POST",
      body: { username, password: body.password },
    });
    assert.equal(result.status, 200);
    assert.deepEqual(Object.keys(result.data), ["token"]);
    assert.equal(
      (await request("/users/me", { token: result.data.token })).data.user.id,
      created.data.userId,
    );
  }
  // The restored login handler uses the original username-only contract.
  for (const username of ["PROFILE@TEST.EXAMPLE", "+212 612-345678"]) {
    assert.equal((await request("/users/login", {
      method: "POST", body: { username, password: body.password },
    })).status, 401);
  }
});

test("login, session and writes reject invalid, expired, missing or inactive identities", async () => {
  for (const username of [
    f.owner.username,
    f.suspended.username,
    "missing_user",
  ]) {
    assert.equal(
      (
        await request("/users/login", {
          method: "POST",
          body: { username, password: "wrong-password" },
        })
      ).status,
      401,
    );
  }
  assert.equal(
    (
      await request("/users/login", {
        method: "POST",
        body: { username: f.suspended.username, password: f.password },
      })
    ).status,
    401,
  );
  for (const token of [
    undefined,
    "broken",
    f.token(f.owner, { expiresIn: -1 }),
    f.token(f.suspended),
  ]) {
    assert.equal((await request("/users/me", { token })).status, 401);
    assert.equal(
      (
        await request(`/users/${f.owner.id}`, {
          method: "PATCH",
          token,
          body: { bio: "No" },
        })
      ).status,
      401,
    );
  }
  const session = await request("/users/me", { user: f.owner });
  assert.equal(session.status, 200);
  assert.equal(session.data.user.username, f.owner.username);
  assert.equal("login_credentials" in session.data.user, false);
});

test("public profile joins SQL identity and Mongo counts without leaking credentials", async () => {
  const { status, data } = await request(`/users/${f.owner.id}`);
  assert.equal(status, 200);
  assert.equal(data.user.username, f.owner.username);
  assert.equal(data.user.posts_count, 2);
  assert.equal(data.user.followers_count, 0);
  assert.equal(data.user.can_view_posts, true);
  assert.equal(data.user.is_own_profile, false);
  assert.equal(data.viewer_id, null);
  assert.equal("login_credentials" in data.user, false);
  assert.equal("user_role" in data.user, false);
  assert.equal((await request("/users/nope")).status, 400);
  assert.equal((await request("/users/999999")).status, 404);
  assert.equal((await request(`/users/${f.suspended.id}`)).status, 404);
});

test("only the owner can edit allowed fields, and changes persist across sessions", async () => {
  const path = `/users/${f.owner.id}`;
  assert.equal(
    (
      await request(path, {
        method: "PATCH",
        user: f.reader,
        body: { bio: "intruder" },
      })
    ).status,
    403,
  );
  for (const body of [
    { user_role: "admin" },
    { id: f.reader.id },
    { is_private: "true" },
    { bio: "x".repeat(151) },
    { username: "bad space" },
    { profile_picture_url: "javascript:alert(1)" },
    {},
  ]) {
    assert.equal(
      (await request(path, { method: "PATCH", user: f.owner, body })).status,
      400,
    );
  }
  assert.equal(
    (
      await request(path, {
        method: "PATCH",
        user: f.owner,
        body: { username: f.reader.username },
      })
    ).status,
    409,
  );
  const values = {
    username: "updated_owner",
    bio: "A new bio 👋",
    profile_picture_url: "https://example.test/avatar.png",
    is_private: false,
  };
  assert.equal(
    (await request(path, { method: "PATCH", user: f.owner, body: values }))
      .status,
    200,
  );
  const saved = (await request(path)).data.user;
  for (const [key, value] of Object.entries(values))
    assert.equal(saved[key], value);
  assert.equal(
    (await request("/users/me", { user: f.owner })).data.user.username,
    values.username,
  );
  assert.equal(
    (
      await request("/users/login", {
        method: "POST",
        body: { username: values.username, password: f.password },
      })
    ).status,
    200,
  );
});

test("private profiles hide posts/connections and direct posts until recipient accepts", async () => {
  const target = `/users/${f.privateOwner.id}`;
  const profile = (await request(target, { user: f.reader })).data.user;
  assert.equal(profile.can_view_posts, false);
  for (const suffix of ["posts", "followers", "following"])
    assert.equal(
      (await request(`${target}/${suffix}`, { user: f.reader })).status,
      403,
    );
  assert.equal(
    (await request(`/posts/${f.privatePost._id}`, { user: f.reader })).status,
    404,
  );
  const follow = await request(`${target}/follow`, {
    method: "POST",
    user: f.reader,
  });
  assert.equal(follow.status, 201);
  assert.equal(follow.data.newFollow.status, "pending");
  assert.equal(
    (await request(`${target}/follow`, { method: "POST", user: f.reader }))
      .status,
    409,
  );
  assert.equal(
    (await request(target, { user: f.reader })).data.user.follow_status,
    "pending",
  );
  assert.equal(
    (await request(`${target}/posts`, { user: f.reader })).status,
    403,
  );
  assert.equal(
    (
      await request(`/users/${f.reader.id}/request`, {
        method: "PATCH",
        user: f.owner,
        body: { action: "accept" },
      })
    ).status,
    404,
  );
  const pending = await request("/users/me/requests", { user: f.privateOwner });
  assert.equal(pending.data.users[0].id, f.reader.id);
  assert.equal(
    (
      await request(`/users/${f.reader.id}/request`, {
        method: "PATCH",
        user: f.privateOwner,
        body: { action: "accept" },
      })
    ).status,
    200,
  );
  assert.equal(
    (await request(`${target}/posts`, { user: f.reader })).data.posts[0]._id,
    String(f.privatePost._id),
  );
  assert.equal(
    (await request(`/posts/${f.privatePost._id}`, { user: f.reader })).status,
    200,
  );
  assert.equal(
    (await request(`${target}/followers`, { user: f.reader })).data.users[0].id,
    f.reader.id,
  );
  assert.equal((await request(target)).data.user.followers_count, 1);
  assert.equal(
    (await request(`${target}/follow`, { method: "DELETE", user: f.reader }))
      .status,
    200,
  );
  assert.equal(
    (await request(`${target}/posts`, { user: f.reader })).status,
    403,
  );
  assert.equal(
    (await request(`/posts/${f.privatePost._id}`, { user: f.reader })).status,
    404,
  );
});

test("public follows update counts; private requests can be cancelled and declined", async () => {
  const path = `/users/${f.owner.id}/follow`;
  assert.equal(
    (await request(path, { method: "POST", user: f.owner })).status,
    400,
  );
  assert.equal(
    (await request(path, { method: "POST", user: f.reader })).data.newFollow
      .status,
    "accepted",
  );
  assert.equal(
    (await request(`/users/${f.owner.id}`)).data.user.followers_count,
    1,
  );
  assert.equal(
    (await request(`/users/${f.reader.id}`)).data.user.following_count,
    1,
  );
  const removed = await request(path, { method: "DELETE", user: f.reader });
  assert.equal(removed.status, 200);
  assert.equal(removed.data.message, "Follow relationship removed.");
  assert.equal((await request(path, { method: "DELETE", user: f.reader })).status, 404);
  const privatePath = `/users/${f.privateOwner.id}/follow`;
  await request(privatePath, { method: "POST", user: f.reader });
  await request(privatePath, { method: "DELETE", user: f.reader });
  assert.equal(
    (await request("/users/me/requests", { user: f.privateOwner })).data.users
      .length,
    0,
  );
  await request(privatePath, { method: "POST", user: f.reader });
  assert.equal(
    (
      await request(`/users/${f.reader.id}/request`, {
        method: "PATCH",
        user: f.privateOwner,
        body: { action: "decline" },
      })
    ).status,
    200,
  );
  assert.equal(
    (await request(`/users/${f.privateOwner.id}`, { user: f.reader })).data.user
      .follow_status,
    "none",
  );
});

test("privacy updates immediately govern profile, direct post and comments access", async () => {
  const path = `/users/${f.owner.id}`;
  await request(path, {
    method: "PATCH",
    user: f.owner,
    body: { is_private: true },
  });
  assert.equal((await request(`${path}/posts`)).status, 403);
  assert.equal((await request(`/posts/${f.post._id}`)).status, 404);
  assert.equal((await request(`/posts/${f.post._id}/comments`)).status, 404);
  assert.equal((await request(`${path}/posts`, { user: f.owner })).status, 200);
  await request(path, {
    method: "PATCH",
    user: f.owner,
    body: { is_private: false },
  });
  assert.equal((await request(`${path}/posts`)).status, 200);
});

test("posts are paginated without duplicates, deleted posts excluded, malformed cursors rejected", async () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({
    _id: new mongoose.Types.ObjectId(),
    author_id: String(f.reader.id),
    type: "image",
    caption: `Post ${i}`,
    media: [],
    is_deleted: i === 0,
  }));
  await f.connection.collection("posts").insertMany(rows);
  const path = `/users/${f.reader.id}/posts`;
  const first = (await request(`${path}?limit=10`)).data;
  const second = (await request(`${path}?limit=10&cursor=${first.next_cursor}`))
    .data;
  assert.equal(first.posts.length, 10);
  assert.equal(second.posts.length, 4);
  assert.equal(second.next_cursor, null);
  assert.equal(
    new Set([...first.posts, ...second.posts].map((post) => post._id)).size,
    14,
  );
  for (const query of ["limit=0", "limit=51", "cursor=bad", "limit=1&limit=2"])
    assert.equal((await request(`${path}?${query}`)).status, 400);
});
