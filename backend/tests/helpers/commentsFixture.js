import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { PrismaClient } from "@prisma/client";

const backend = fileURLToPath(new URL("../../", import.meta.url));
const execFileAsync = promisify(execFile);

async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

// Owns only temporary databases and child processes; never reads the project's .env.
export async function startCommentsFixture() {
  const directory = await mkdtemp(path.join(tmpdir(), "instagram-comments-test-"));
  const mongoPort = await freePort();
  const apiPort = await freePort();
  const env = {
    ...process.env,
    MONGO_URI: `mongodb://127.0.0.1:${mongoPort}/comments_test`,
    DATABASE_URL: `file:${path.join(directory, "users.db")}`,
    JWT_SECRET_KEY: randomBytes(32).toString("hex"),
    PORT: String(apiPort),
  };
  await mkdir(path.join(directory, "mongo"));
  const mongoProcess = spawn(process.env.MONGOD_BINARY || "mongod", [
    "--dbpath", path.join(directory, "mongo"), "--port", String(mongoPort),
    "--bind_ip", "127.0.0.1", "--logpath", path.join(directory, "mongo.log"), "--quiet",
  ], { stdio: "ignore" });
  let spawnError;
  mongoProcess.on("error", (error) => { spawnError = error; });
  let connection, prisma, api;
  const cleanup = async () => {
    if (api && api.exitCode === null) {
      const exited = once(api, "exit"); api.kill("SIGTERM"); await exited;
    }
    if (prisma) await prisma.$disconnect();
    if (connection) await connection.close();
    if (mongoProcess.pid && mongoProcess.exitCode === null) {
      const exited = once(mongoProcess, "exit"); mongoProcess.kill("SIGTERM"); await exited;
    }
    await rm(directory, { recursive: true, force: true });
  };
  try {
    connection = await mongoose.createConnection(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 }).asPromise();
    if (spawnError) throw spawnError;
    await writeFile(path.join(directory, "users.db"), "");
    await execFileAsync(process.execPath, [
      path.join(backend, "node_modules/prisma/build/index.js"),
      "db", "push", "--schema", path.join(backend, "prisma/schema.prisma"), "--skip-generate",
    ], { cwd: directory, env });
    prisma = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
    const password = "Comments-test-password-123!";
    const users = [];
    for (const username of ["comment_owner", "comment_reader", "private_owner", "suspended_user"]) {
      users.push(await prisma.user.create({ data: {
        username,
        profile: { create: {
          is_private: username === "private_owner",
          account_status: username === "suspended_user" ? "suspended" : "active",
        } },
        login_credentials: { create: { email: `${username}@example.test`, password: bcrypt.hashSync(password, 4) } },
      } }));
    }
    const [owner, reader, privateOwner, suspended] = users;
    const post = { _id: new mongoose.Types.ObjectId(), author_id: String(owner.id), type: "image", caption: "A post for testing comments", media: [], is_deleted: false, created_at: new Date(), updated_at: new Date() };
    const privatePost = { ...post, _id: new mongoose.Types.ObjectId(), author_id: String(privateOwner.id), caption: "Private post" };
    const otherPost = { ...post, _id: new mongoose.Types.ObjectId(), caption: "Another post" };
    await connection.collection("posts").insertMany([post, privatePost, otherPost]);
    let serverOutput = "";
    api = spawn(process.execPath, [path.join(backend, "src/app.js")], { cwd: directory, env, stdio: ["ignore", "pipe", "pipe"] });
    api.stdout.on("data", (data) => { serverOutput += data; });
    api.stderr.on("data", (data) => { serverOutput += data; });
    const base = `http://127.0.0.1:${apiPort}`;
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(base);
        if (response.ok) break;
      } catch { /* Wait for Express to start. */ }
      if (api.exitCode !== null || attempt >= 100) throw new Error(`Test API failed to start: ${serverOutput}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const token = (user, options = {}) => jwt.sign({ id: user.id, username: user.username }, env.JWT_SECRET_KEY, { expiresIn: "1h", ...options });
    return { base, directory, connection, prisma, post, privatePost, otherPost, owner, reader, privateOwner, suspended, password, token, cleanup };
  } catch (error) {
    await cleanup();
    if (spawnError) throw new Error("Comments integration tests require mongod on PATH (or MONGOD_BINARY).", { cause: spawnError });
    throw error;
  }
}
