import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import express from "express";
import multer from "multer";
import sharp from "sharp";
import { stripVideoMetadata } from "../utils/videoProcessor.js";
import Post from "../models/posts.js";

const router = express.Router();

const IMAGE_DIR = path.resolve("uploads/posts");
const VIDEO_DIR = path.resolve("uploads/videos");

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska"];

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      return cb(new Error("Unsupported image format."));
    }
    cb(null, true);
  },
});

const videoStorage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      await fs.mkdir(VIDEO_DIR, { recursive: true });
      cb(null, VIDEO_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".mp4";
    cb(null, `raw-${crypto.randomUUID()}${ext}`);
  },
});

const videoUpload = multer({
  storage: videoStorage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_VIDEO_TYPES.includes(file.mimetype)) {
      return cb(new Error("Unsupported video format."));
    }
    cb(null, true);
  },
});

async function saveCleanImage(buffer) {
  await fs.mkdir(IMAGE_DIR, { recursive: true });
  const fileName = `${crypto.randomUUID()}.webp`;
  const outputPath = path.join(IMAGE_DIR, fileName);

  await sharp(buffer)
    .rotate()
    .resize(1080, 1350, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toFile(outputPath);

  return `/uploads/posts/${fileName}`;
}

function getUserId(req) {
  return String(req.user?.id ?? req.user?._id ?? "");
}

function isPostOwner(post, userId) {
  return Boolean(userId) && String(post.author_id) === String(userId);
}

function normalizeMediaUrls(media) {
  if (!Array.isArray(media)) return [];
  return media
    .map((item) => (typeof item === "string" ? item.trim() : item?.url?.trim()))
    .filter((url) => typeof url === "string" && url.length > 0 && !url.startsWith("blob:"));
}

router.post("/video", (req, res, next) => {
  videoUpload.single("video")(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: "No video file provided." });

    try {
      const cleanFilename = await stripVideoMetadata(req.file.path);
      return res.status(201).json({
        filename: cleanFilename,
        url: `/uploads/videos/${cleanFilename}`,
        type: "video",
      });
    } catch (processErr) {
      return next(processErr);
    }
  });
});

router.post("/images", (req, res, next) => {
  imageUpload.array("images", 10)(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.files?.length) {
      return res.status(400).json({ error: "No image files provided." });
    }

    try {
      const items = await Promise.all(
        req.files.map(async (file) => ({
          url: await saveCleanImage(file.buffer),
          type: "image",
        }))
      );
      return res.status(201).json({ media: items });
    } catch (processErr) {
      return next(processErr);
    }
  });
});

router.post("/publish", async (req, res, next) => {
  try {
    const author_id = getUserId(req);
    const { caption = "", media, type = "reel" } = req.body;

    if (!author_id) {
      return res.status(401).json({ error: "Unauthorized user." });
    }

    const normalizedMedia = normalizeMediaUrls(media);
    if (normalizedMedia.length === 0) {
      return res.status(400).json({ error: "Valid non-blob media URLs are required." });
    }

    const post = await Post.create({
      author_id,
      type,
      caption: typeof caption === "string" ? caption.trim() : "",
      media: normalizedMedia,
    });

    return res.status(201).json(post);
  } catch (err) {
    return next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const filter = { is_deleted: false };
    filter.type = req.query.type ? String(req.query.type) : "reel";

    const posts = await Post.find(filter).sort({ created_at: -1 });
    return res.json(posts);
  } catch (err) {
    return next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const post = await Post.findOne({ _id: req.params.id, is_deleted: false });
    if (!post) {
      return res.status(404).json({ error: "Post not found." });
    }
    return res.json(post);
  } catch (err) {
    return next(err);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const post = await Post.findOne({ _id: req.params.id, is_deleted: false });

    if (!post) {
      return res.status(404).json({ error: "Post not found." });
    }
    if (!isPostOwner(post, userId)) {
      return res.status(403).json({ error: "Not authorized to edit this post." });
    }

    if (typeof req.body.caption === "string") {
      post.caption = req.body.caption.trim();
    }
    post.updated_at = new Date();
    await post.save();

    return res.json(post);
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const post = await Post.findOne({ _id: req.params.id, is_deleted: false });

    if (!post) {
      return res.status(404).json({ error: "Post not found." });
    }
    if (!isPostOwner(post, userId)) {
      return res.status(403).json({ error: "Not authorized to delete this post." });
    }

    post.is_deleted = true;
    post.updated_at = new Date();
    await post.save();

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

export default router;