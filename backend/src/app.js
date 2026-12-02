import express from "express";
import cors from "cors";
import path from "path";
import prisma from "./config/db.sql.js";
import { initRedis } from "./config/redis.js";
import { initUsernameBloom } from "./utils/reserveUsername.js";
import userRoutes from "./routes/userRoutes.js";
import usernameRoutes from "./routes/username.js";
import postRoutes from "./routes/reelsRoutes.js";
import likesRoutes from "./routes/likesRoutes.js";
import commentRoutes from "./routes/commentRoutes.js";
import authMiddleware from "./middleware/authMiddleWare.js";
import rateLimiter from "./middleware/rateLimiter.js";

const app = express();

app.use(cors());
app.use(express.json());
app.use(rateLimiter);

app.use("/uploads", express.static(path.resolve("uploads")));

const PORT = process.env.PORT || 5000;

app.get("/", (req, res) => {
  res.send("Hello, Express!");
});

app.use("/users", userRoutes);
app.use("/usernames", usernameRoutes);
app.use("/reels", authMiddleware, postRoutes);
app.use("/likes", authMiddleware, likesRoutes);
app.use("/posts/:postId/comments", commentRoutes);

async function startServer() {
  await Promise.all([
    initUsernameBloom(prisma),
    initRedis(),
  ]);

  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
