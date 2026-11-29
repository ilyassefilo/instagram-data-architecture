import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createServer } from "node:net";
import mongoose from "mongoose";
import { startCommentsFixture } from "./helpers/commentsFixture.js";

let f, browser, vite, origin;
before(
  async () => {
    f = await startCommentsFixture();
    const { chromium } = await import(
      process.env.COMMENTS_PLAYWRIGHT_MODULE || "playwright"
    );
    browser = await chromium.launch({
      headless: true,
      ...(process.env.COMMENTS_CHROMIUM_PATH
        ? { executablePath: process.env.COMMENTS_CHROMIUM_PATH }
        : {}),
    });
    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address();
    await new Promise((resolve) => server.close(resolve));
    origin = `http://127.0.0.1:${port}`;
    const frontend = fileURLToPath(new URL("../../frontend/", import.meta.url));
    vite = spawn(
      process.execPath,
      [
        path.join(frontend, "node_modules/vite/bin/vite.js"),
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
      ],
      {
        cwd: frontend,
        env: { ...process.env, VITE_BACKEND_URL_LOCATION: f.base },
        stdio: "ignore",
      },
    );
    for (let attempt = 0; ; attempt++) {
      try {
        if ((await fetch(origin)).ok) break;
      } catch {
        /* Wait for Vite. */
      }
      if (vite.exitCode !== null || attempt >= 100)
        throw new Error("Profile test frontend did not start.");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  },
  { timeout: 30000 },
);

after(async () => {
  if (browser) await browser.close();
  if (vite && vite.exitCode === null) {
    const exited = once(vite, "exit");
    vite.kill();
    await exited;
  }
  if (f) await f.cleanup();
});

async function login(page, user = f.owner) {
  await page
    .getByRole("textbox", { name: "Mobile number, username or email address" })
    .fill(user.username);
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill(f.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

test("browser: login redirects, edit persists, own-only actions, placeholders and logout", async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${origin}/profile`);
    await page.waitForURL(/\/login\?/);
    await login(page);
    await page.waitForURL(`${origin}/profile`);
    await page
      .getByRole("heading", { name: f.owner.username, exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Edit Profile", exact: true }).click();
    await page
      .getByLabel("Bio", { exact: true })
      .fill("Everyday moments, captured here. 📸");
    // Simulate a failed save and confirm the editor retains its draft.
    await page.route(`${f.base}/users/${f.owner.id}`, (route) =>
      route.request().method() === "PATCH" ? route.abort() : route.continue(),
    );
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await page.getByRole("alert").waitFor();
    assert.equal(
      await page.getByLabel("Bio", { exact: true }).count(),
      1,
      await page.locator("body").innerText(),
    );
    assert.equal(
      await page.getByLabel("Bio", { exact: true }).inputValue(),
      "Everyday moments, captured here. 📸",
    );
    await page.unroute(`${f.base}/users/${f.owner.id}`);
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await page.waitForURL(`${origin}/profile`);
    await page
      .getByText("Everyday moments, captured here. 📸", { exact: true })
      .waitFor();
    await page.reload();
    await page
      .getByText("Everyday moments, captured here. 📸", { exact: true })
      .waitFor();
    await page.getByRole("tab", { name: "Saved", exact: true }).click();
    await page
      .getByText("Coming soon. This feature is not available yet.", {
        exact: true,
      })
      .waitFor();
    await page.getByRole("tab", { name: "Posts", exact: true }).click();
    await page
      .getByRole("link", {
        name: "Open post: A post for testing comments",
        exact: true,
      })
      .waitFor();
    if (process.env.PROFILE_SCREENSHOT_DIR)
      await page.screenshot({
        path: path.join(
          process.env.PROFILE_SCREENSHOT_DIR,
          "profile-desktop.png",
        ),
        fullPage: true,
      });
    await page
      .getByRole("link", {
        name: "Open post: A post for testing comments",
        exact: true,
      })
      .click();
    await page
      .getByRole("heading", { name: "Comments (0)", exact: true })
      .waitFor();
    await page.goto(`${origin}/profile/${f.reader.id}`);
    assert.equal(
      await page
        .getByRole("button", { name: "Edit Profile", exact: true })
        .count(),
      0,
    );
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await page
      .getByRole("button", { name: "Following", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "1 followers", exact: true }).waitFor();
    await page.reload();
    await page
      .getByRole("button", { name: "Following", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Following", exact: true }).click();
    await page.getByRole("button", { name: "Follow", exact: true }).waitFor();
    await page.getByRole("button", { name: "0 followers", exact: true }).waitFor();
    await page.getByRole("button", { name: "Log out", exact: true }).click();
    await page
      .getByRole("link", { name: "Log in to follow", exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(() => localStorage.getItem("token")),
      null,
    );
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("browser: private request approval unlocks posts, mobile navigation and follower modal", async () => {
  const reader = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const owner = await browser.newContext();
  const page = await reader.newPage(),
    ownerPage = await owner.newPage();
  try {
    await page.goto(`${origin}/profile/${f.privateOwner.id}`);
    await page
      .getByRole("heading", { name: "This account is private" })
      .waitFor();
    await page
      .getByRole("link", { name: "Log in to follow", exact: true })
      .click();
    await login(page, f.reader);
    await page.waitForURL(`${origin}/profile/${f.privateOwner.id}`);
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await page
      .getByRole("button", { name: "Requested", exact: true })
      .waitFor();
    assert.equal(
      await page.getByRole("link", { name: "Open post: Private post" }).count(),
      0,
    );
    await ownerPage.goto(`${origin}/login`);
    await login(ownerPage, f.privateOwner);
    await ownerPage
      .getByRole("button", { name: "View follow requests" })
      .click();
    await ownerPage
      .getByRole("button", { name: "Accept", exact: true })
      .click();
    await ownerPage.getByText("No pending follow requests.").waitFor();
    await page.reload();
    await page
      .getByRole("link", { name: "Open post: Private post", exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
    );
    await page
      .getByRole("button", { name: "1 followers", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: f.reader.username, exact: true })
      .waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("dialog").count(), 0);
    if (process.env.PROFILE_SCREENSHOT_DIR)
      await page.screenshot({
        path: path.join(
          process.env.PROFILE_SCREENSHOT_DIR,
          "profile-mobile.png",
        ),
        fullPage: true,
      });
    await page.getByRole("button", { name: "Following", exact: true }).click();
    await page
      .getByRole("heading", { name: "This account is private" })
      .waitFor();
  } finally {
    await reader.close();
    await owner.close();
  }
});

test("browser: registration, invalid login, expired and malformed sessions recover safely", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(`${origin}/register`);
    await page
      .getByLabel("Email address", { exact: true })
      .fill("browser-profile@example.test");
    await page.getByLabel("Username", { exact: true }).fill("browser_profile");
    await page
      .getByLabel("Password", { exact: true })
      .fill("Browser-profile-123");
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await page.waitForURL(`${origin}/login`);
    await page
      .getByRole("textbox", {
        name: "Mobile number, username or email address",
      })
      .fill("browser_profile");
    await page
      .getByRole("textbox", { name: "Password", exact: true })
      .fill("incorrect");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await page.getByRole("alert").waitFor();
    await page
      .getByRole("textbox", { name: "Password", exact: true })
      .fill("Browser-profile-123");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await page.waitForURL(`${origin}/profile`);
    await page
      .getByRole("heading", { name: "browser_profile", exact: true })
      .waitFor();
    await page
      .getByRole("heading", { name: "Share your first photo" })
      .waitFor();
    for (const token of ["not-a-token", f.token(f.owner, { expiresIn: -1 })]) {
      await page.evaluate(
        (value) => localStorage.setItem("token", value),
        token,
      );
      await page.goto(`${origin}/settings`);
      await page.waitForURL(/\/login\?returnTo=%2Fsettings$/);
      assert.equal(
        await page.evaluate(() => localStorage.getItem("token")),
        null,
      );
    }
  } finally {
    await context.close();
  }
});

test("browser: post pagination and missing profiles", async () => {
  await f.connection.collection("posts").insertMany(
    Array.from({ length: 14 }, (_, i) => ({
      _id: new mongoose.Types.ObjectId(),
      author_id: String(f.reader.id),
      type: "image",
      media: [],
      caption: `Grid post ${i}`,
      is_deleted: false,
    })),
  );
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(`${origin}/profile/${f.reader.id}`);
    await page
      .getByRole("button", { name: "Load more posts", exact: true })
      .waitFor();
    assert.equal(
      await page.getByRole("link", { name: /^Open post: Grid post/ }).count(),
      12,
    );
    await page
      .getByRole("button", { name: "Load more posts", exact: true })
      .click();
    await page
      .getByRole("link", { name: "Open post: Grid post 0", exact: true })
      .waitFor();
    assert.equal(
      await page.getByRole("link", { name: /^Open post: Grid post/ }).count(),
      14,
    );
    await page.goto(`${origin}/profile/999999`);
    await page
      .getByRole("alert")
      .filter({ hasText: "User not found." })
      .waitFor();
  } finally {
    await context.close();
  }
});
