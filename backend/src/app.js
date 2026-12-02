import express from "express";
import cors from "cors";
// Import the nesseray routes
import prisma from "./config/db.sql.js";
import { initUsernameBloom } from "./utils/reserveUsername.js";
import userRoutes from "./routes/userRoutes.js";
import usernameRoutes from "./routes/username.js";
import postRoutes from "./routes/reelsRoutes.js";
import likesRoutes from "./routes/likesRoutes.js";
import authMiddleware from "./middleware/authMiddleware.js" ;
import path from "path";

// Initial Middlewares (Interceptors)
const app = express();

app.use(cors());
app.use(express.json());


app.use("/uploads", express.static(path.resolve("uploads")));
// HELPERS FUNCTION
const PORT = process.env.PORT || 5000;

app.get("/", (req, res) => {
  res.send("Hello, Express!");
});

app.use("/users", userRoutes);
// On server startup (e.g., before app.listen)
app.use("/usernames", usernameRoutes);
app.use("/reels", authMiddleware, postRoutes); // Apply authMiddleware to /reels 
app.use("/likes", authMiddleware, likesRoutes); // Apply authMiddleware to /likes

/* app.post("/upload", uploadVideoMiddleware, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No video file provided." });
    }

    // 2. Strip metadata from the temporary file
    const cleanAssetName = await stripVideoMetadata(req.file.path);

    // 3. Return the clean asset name string
    return res.status(201).json({
      message: "Video uploaded and metadata stripped successfully.",
      asset_name: cleanAssetName,
      url: `/uploads/videos/${cleanAssetName}`,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.use("/posts/:postId/comments", commentRoutes);
app.use("/posts", postRoutes);
app.use("/reels",  reels); */
async function startServer() {
  await initUsernameBloom(prisma);

  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
