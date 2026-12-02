import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import express from "express";
import multer from "multer";
import sharp from "sharp";
import { stripVideoMetadata } from "../utils/videoProcessor.js";
import Post from "../models/posts.js";
import prisma from "../config/db.sql.js";
import cache from "../utils/cache.js";
import {
  encodeMongoCursor,
  parseLimit,
  parseMongoCursor,
} from "../utils/pagination.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function enrichPostsWithAuthors(posts) {
  const authorIds = [
    ...new Set(
      posts
        .map((p) => Number(p.author_id))
        .filter((id) => Number.isSafeInteger(id) && id > 0)
    ),
  ];

  if (authorIds.length === 0) {
    return posts.map((p) => ({ ...p, author: null }));
  }

  const authors = await prisma.user.findMany({
    where: { id: { in: authorIds } },
    select: { id: true, username: true, profile_picture_url: true },
  });
  const byId = new Map(authors.map((a) => [String(a.id), a]));

  return posts.map((p) => ({
    ...p,
    author: byId.get(String(p.author_id)) ?? null,
  }));
}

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
    const numericAuthorId = Number(author_id);
    const { caption = "", media, type = "reel" } = req.body;

    if (!author_id || !Number.isSafeInteger(numericAuthorId) || numericAuthorId <= 0) {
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

    try {
      await prisma.profile.upsert({
        where: { user_id: numericAuthorId },
        update: { posts_count: { increment: 1 } },
        create: { user_id: numericAuthorId, posts_count: 1 },
      });
    } catch (counterErr) {
      await Post.deleteOne({ _id: post._id }).catch(() => {});
      throw counterErr;
    }

    cache.delByPrefix("reels:");
    cache.delByPrefix(`profile:${numericAuthorId}:`);
    cache.delByPrefix(`user:${numericAuthorId}:`);
    return res.status(201).json(post);
  } catch (err) {
    return next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const { limit, error: limitError } = parseLimit(req.query.limit);
    if (limitError) {
      return res.status(400).json({ error: limitError });
    }

    const { filter: cursorFilter, error: cursorError } = parseMongoCursor(req.query.cursor);
    if (cursorError) {
      return res.status(400).json({ error: cursorError });
    }

    const rawType = typeof req.query.type === "string" ? req.query.type.trim() : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const authorId = typeof req.query.author_id === "string" ? req.query.author_id.trim() : "";

    const baseFilter = { is_deleted: false };
    if (rawType && rawType !== "all") {
      baseFilter.type = rawType;
    }
    if (authorId) {
      baseFilter.author_id = authorId;
    }
    if (search) {
      baseFilter.caption = { $regex: escapeRegex(search), $options: "i" };
    }

    const cacheKey = `reels:list:${rawType || "all"}:${authorId}:${search.toLowerCase()}:${limit}:${req.query.cursor ?? "start"}`;
    const { value: payload, hit } = await cache.getOrSet(cacheKey, 20_000, async () => {
      const queryFilter = cursorFilter ? { ...baseFilter, ...cursorFilter } : baseFilter;

      const [rows, total] = await Promise.all([
        Post.find(queryFilter).sort({ created_at: -1, _id: -1 }).limit(limit + 1).lean(),
        Post.countDocuments(baseFilter),
      ]);

      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const next_cursor = rows.length > limit && last ? encodeMongoCursor(last) : null;
      const posts = await enrichPostsWithAuthors(page);

      return {
        posts,
        total,
        next_cursor,
      };
    });

    res.set("X-Cache", hit ? "HIT" : "MISS");
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const cacheKey = `reels:item:${req.params.id}`;
    const { value: post, hit } = await cache.getOrSet(cacheKey, 30_000, async () => {
      return Post.findOne({ _id: req.params.id, is_deleted: false }).lean();
    });
    if (!post) {
      cache.del(cacheKey);
      return res.status(404).json({ error: "Post not found." });
    }
    res.set("X-Cache", hit ? "HIT" : "MISS");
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
    cache.delByPrefix("reels:");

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

    const numericUserId = Number(userId);
    if (Number.isSafeInteger(numericUserId) && numericUserId > 0) {
      await prisma.profile.updateMany({
        where: { user_id: numericUserId, posts_count: { gt: 0 } },
        data: { posts_count: { decrement: 1 } },
      });
      cache.delByPrefix(`profile:${numericUserId}:`);
      cache.delByPrefix(`user:${numericUserId}:`);
    }

    cache.delByPrefix("reels:");

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

export default router;