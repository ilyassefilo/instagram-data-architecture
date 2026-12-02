import express from "express";
import mongoose from "mongoose";
import Like from "../models/likes.js";
import Post from "../models/posts.js";
import prisma from "../config/db.sql.js";
import {
  encodeMongoCursor,
  parseLimit,
  parseMongoCursor,
} from "../utils/pagination.js";
import cache from "../utils/cache.js";

const router = express.Router();

function getUserId(req) {
  return String(req.user?.id ?? req.user?._id ?? "");
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// GET paginated likes for a post (/:id where :id is post_id)
router.get("/:id", async (req, res, next) => {
  try {
    const { id: postId } = req.params;
    if (!isValidObjectId(postId)) {
      return res.status(400).json({ error: "Invalid post ID." });
    }

    const { limit, error: limitError } = parseLimit(req.query.limit);
    if (limitError) {
      return res.status(400).json({ error: limitError });
    }

    const { filter: cursorFilter, error: cursorError } = parseMongoCursor(req.query.cursor);
    if (cursorError) {
      return res.status(400).json({ error: cursorError });
    }

    const post = await Post.findOne({ _id: postId, is_deleted: false }).select("_id");
    if (!post) {
      return res.status(404).json({ error: "Post not found." });
    }

    const filter = cursorFilter ? { post_id: postId, ...cursorFilter } : { post_id: postId };
    const viewerId = getUserId(req);
    const cacheKey = `likes:${postId}:viewer:${viewerId || "anon"}:${limit}:${req.query.cursor ?? "start"}`;

    const { value: payload, hit } = await cache.getOrSet(cacheKey, 15_000, async () => {
      const [rows, count, likedDoc] = await Promise.all([
        Like.find(filter).sort({ created_at: -1, _id: -1 }).limit(limit + 1).lean(),
        Like.countDocuments({ post_id: postId }),
        viewerId ? Like.exists({ post_id: postId, user_id: viewerId }) : Promise.resolve(null),
      ]);

      const likes = rows.slice(0, limit);
      const last = likes.at(-1);
      const next_cursor = rows.length > limit && last ? encodeMongoCursor(last) : null;

      const userIds = [
        ...new Set(
          likes
            .map((entry) => Number(entry.user_id))
            .filter((id) => Number.isSafeInteger(id) && id > 0)
        ),
      ];

      const users = userIds.length
        ? await prisma.user.findMany({
            where: { id: { in: userIds } },
            select: {
              id: true,
              username: true,
              bio: true,
              profile_picture_url: true,
            },
          })
        : [];
      const usersById = new Map(users.map((u) => [String(u.id), u]));

      const hydratedLikes = likes.map((entry) => ({
        ...entry,
        user: usersById.get(String(entry.user_id)) ?? null,
      }));

      return {
        post_id: postId,
        count,
        likedByMe: Boolean(likedDoc),
        likes: hydratedLikes,
        next_cursor,
      };
    });

    res.set("X-Cache", hit ? "HIT" : "MISS");
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

// POST perform new like operation (/:id where :id is post_id)
router.post("/:id", async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized user." });
    }

    const { id: postId } = req.params;
    if (!isValidObjectId(postId)) {
      return res.status(400).json({ error: "Invalid post ID." });
    }

    const post = await Post.findOne({ _id: postId, is_deleted: false }).select("_id");
    if (!post) {
      return res.status(404).json({ error: "Post not found." });
    }

    const like = await Like.create({
      post_id: postId,
      user_id: userId,
    });

    cache.delByPrefix(`likes:${postId}:`);
    const count = await Like.countDocuments({ post_id: postId });
    return res.status(201).json({ like, count });
  } catch (err) {
    // Unique index { post_id: 1, user_id: 1 } prevents duplicate likes
    if (err?.code === 11000) {
      return res.status(409).json({ error: "Post already liked by this user." });
    }
    return next(err);
  }
});

// DELETE remove like operation (/:id where :id is post_id)
router.delete("/:id", async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized user." });
    }

    const { id: postId } = req.params;
    if (!isValidObjectId(postId)) {
      return res.status(400).json({ error: "Invalid post ID." });
    }

    const deleted = await Like.findOneAndDelete({
      post_id: postId,
      user_id: userId,
    });

    if (!deleted) {
      return res.status(404).json({ error: "Like not found for this user." });
    }

    cache.delByPrefix(`likes:${postId}:`);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

export default router;