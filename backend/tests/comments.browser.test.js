import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createServer } from "node:net";
import mongoose from "mongoose";
import { startCommentsFixture } from "./helpers/commentsFixture.js";

let fixture, browser, vite, origin;
before(async () => {
  fixture = await startCommentsFixture();
  const { chromium } = await import(process.env.COMMENTS_PLAYWRIGHT_MODULE || "playwright");
  browser = await chromium.launch({ headless: true,
    ...(process.env.COMMENTS_CHROMIUM_PATH ? { executablePath: process.env.COMMENTS_CHROMIUM_PATH } : {}),
  });
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  origin = `http://127.0.0.1:${port}`;
  const frontend = fileURLToPath(new URL("../../frontend/", import.meta.url));
  vite = spawn(process.execPath, [path.join(frontend, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: frontend, env: { ...process.env, VITE_BACKEND_URL_LOCATION: fixture.base }, stdio: "ignore",
  });
  for (let attempt = 0; ; attempt++) {
    try { if ((await fetch(origin)).ok) break; } catch { /* Wait for Vite. */ }
    if (vite.exitCode !== null || attempt >= 100) throw new Error("Comments test frontend did not start.");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}, { timeout: 30000 });

after(async () => {
  if (browser) await browser.close();
  if (vite && vite.exitCode === null) { const exited = once(vite, "exit"); vite.kill(); await exited; }
  if (fixture) await fixture.cleanup();
});

async function login(page, user = fixture.owner) {
  await page.getByRole("textbox", { name: "Mobile number, username or email address" }).fill(user.username);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(fixture.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL(/\/posts\/[a-f0-9]{24}\/comments$/);
  await page.getByRole("button", { name: "Post comment", exact: true }).waitFor();
}

test("browser: login return, draft, create, reload, edit, delete, and ownership UI", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const url = `${origin}/posts/${fixture.post._id}/comments`;
  try {
    await page.goto(url);
    await page.getByText("No comments yet. Start the conversation.").waitFor();
    await page.getByRole("textbox", { name: "Add a comment" }).fill("A draft before login 👋");
    await page.getByRole("link", { name: "Sign in to comment", exact: true }).click();
    await login(page);
    assert.equal(await page.getByRole("textbox", { name: "Add a comment" }).inputValue(), "A draft before login 👋");
    await page.getByRole("button", { name: "Post comment", exact: true }).click();
    await page.getByRole("heading", { name: "Comments (1)", exact: true }).waitFor();
    await page.reload();
    await page.getByText("A draft before login 👋", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByRole("textbox", { name: "Edit comment", exact: true }).fill("Edited <script>alert('x')</script> safely");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await page.getByText("Comment updated.", { exact: true }).waitFor();
    await page.getByText("Edited <script>alert('x')</script> safely", { exact: true }).waitFor();
    await page.reload();
    await page.getByText("Edited <script>alert('x')</script> safely", { exact: true }).waitFor();
    const other = await browser.newContext();
    try {
      const otherPage = await other.newPage();
      await otherPage.goto(url);
      await otherPage.getByRole("link", { name: "Sign in to comment", exact: true }).click();
      await login(otherPage, fixture.reader);
      await otherPage.getByText("Edited <script>alert('x')</script> safely", { exact: true }).waitFor();
      assert.equal(await otherPage.getByRole("button", { name: "Edit", exact: true }).count(), 0);
      assert.equal(await otherPage.getByRole("button", { name: "Delete", exact: true }).count(), 0);
    } finally { await other.close(); }
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("button", { name: "Confirm delete", exact: true }).click();
    await page.getByText("No comments yet. Start the conversation.").waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Comments (0)", exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test("browser: expired session and network failure preserve drafts; retry persists only once", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(`${origin}/posts/${fixture.post._id}/comments`);
    await page.getByRole("link", { name: "Sign in to comment", exact: true }).click();
    await login(page);
    await page.getByRole("textbox", { name: "Add a comment" }).fill("Keep my draft after expiration");
    await page.evaluate((token) => localStorage.setItem("token", token), fixture.token(fixture.owner, { expiresIn: -1 }));
    await page.getByRole("button", { name: "Post comment", exact: true }).click();
    await page.getByRole("link", { name: "Sign in to continue", exact: true }).click();
    await login(page);
    assert.equal(await page.getByRole("textbox", { name: "Add a comment" }).inputValue(), "Keep my draft after expiration");
    const apiPattern = `${fixture.base}/posts/*/comments`;
    await page.route(apiPattern, (route) => route.request().method() === "POST" ? route.abort() : route.continue());
    await page.getByRole("button", { name: "Post comment", exact: true }).click();
    await page.getByRole("alert").waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Add a comment" }).inputValue(), "Keep my draft after expiration");
    await page.unroute(apiPattern);
    await page.getByRole("button", { name: "Post comment", exact: true }).click();
    await page.getByText("Comment posted.", { exact: true }).waitFor();
    assert.equal(await fixture.connection.collection("comments").countDocuments({ text: "Keep my draft after expiration" }), 1);
    assert.equal(await page.getByRole("textbox", { name: "Add a comment" }).inputValue(), "");
  } finally { await context.close(); }
});

test("browser: pagination, mobile layout, private access and missing post", async () => {
  const rows = Array.from({ length: 25 }, (_, index) => ({
    _id: new mongoose.Types.ObjectId(), post_id: fixture.otherPost._id,
    author_id: String(fixture.owner.id), text: `Pagination comment ${index}`,
    created_at: new Date("2026-01-01T00:00:00Z"), updated_at: new Date("2026-01-01T00:00:00Z"),
  }));
  await fixture.connection.collection("comments").insertMany(rows);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(`${origin}/posts/${fixture.otherPost._id}/comments`);
    await page.getByRole("heading", { name: "Comments (25)", exact: true }).waitFor();
    assert.equal(await page.getByRole("list", { name: "Comments list", exact: true }).getByRole("listitem").count(), 20);
    await page.getByRole("button", { name: "Load more comments", exact: true }).click();
    await page.getByText("Pagination comment 0", { exact: true }).waitFor();
    assert.equal(await page.getByRole("list", { name: "Comments list", exact: true }).getByRole("listitem").count(), 25);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    if (process.env.COMMENTS_SCREENSHOT_PATH) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: process.env.COMMENTS_SCREENSHOT_PATH, fullPage: false });
    }
    await page.goto(`${origin}/posts/${fixture.privatePost._id}/comments`);
    await page.getByRole("alert").waitFor();
    assert.equal(await page.getByText("Private post", { exact: true }).count(), 0);
    await page.getByRole("link", { name: "Sign in to continue", exact: true }).click();
    await login(page, fixture.privateOwner);
    await page.getByText("Private post", { exact: true }).waitFor();
    await page.goto(`${origin}/posts/${new mongoose.Types.ObjectId()}/comments`);
    await page.getByText("Post not found.", { exact: true }).waitFor();
  } finally { await context.close(); }
});
