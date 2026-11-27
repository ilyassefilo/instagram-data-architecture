import express from "express";
import cors from "cors";
// Import the nesseray routes
import userRoutes from "./routes/userRoutes.js";
import postRoutes from "./routes/postRoutes.js";
import commentRoutes from "./routes/commentRoutes.js";

import multer from "multer";

// Initial Middlewares (Interceptors)
const app = express();

app.use(cors());
app.use(express.json());

// CUSTOM MIDDLEWARES
import { uploadVideoMiddleware  } from "./utils/videoProcessor.js";
// HELPERS FUNCTION
import { stripVideoMetadata } from "./utils/videoProcessor.js";
const PORT = process.env.PORT || 5000;

app.get("/", (req, res) => {
  res.send("Hello, Express!");
});

app.use("/users", userRoutes);

app.post("/upload", uploadVideoMiddleware, async (req, res) => {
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

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof multer.MulterError) {
    return res.status(
      error.code === "LIMIT_FILE_SIZE" ? 413 : 400
    ).json({
      message: error.code === "LIMIT_FILE_SIZE"
        ? "Each file must be 50 MB or smaller."
        : "Invalid upload. Check the media field and file limits."
    });
  }

  if (error.status === 400) {
    return res.status(400).json({
      message: "Invalid request body or unsupported media file type."
    });
  }

  return res.status(500).json({
    message: "Unable to complete the request."
  });
});

app.listen(PORT);
