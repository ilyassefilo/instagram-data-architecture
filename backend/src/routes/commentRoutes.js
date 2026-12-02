import express from "express";
import mongoose from "mongoose";
import Comment from "../models/comments.js";
import Post from "../models/posts.js";
import Follow from "../models/follow.js";
import prisma from "../config/db.sql.js";
import authMiddleWare from "../middleware/authMiddleWare.js";
import cache from "../utils/cache.js";

const router = express.Router({ mergeParams: true });
const publicAuthor = { id: true, username: true, profile_picture_url: true };
const userId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

// Reads allow guests on public posts. All mutations require the existing JWT.
router.use((req, res, next) => {
  if (req.method === "GET" && !req.headers.authorization) return next();
  return authMiddleWare(req, res, next);
});

router.use(async (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.params.postId)) {
    return res.status(400).json({ message: "Invalid post ID." });
  }
  if (req.user) {
    const id = userId(req.user.id);
    const viewer = id && await prisma.user.findUnique({
      where: { id }, include: { profile: true },
    });
    if (!viewer || viewer.profile?.account_status !== "active") {
      return res.status(401).json({ message: "Please sign in with an active account." });
    }
    req.commentViewerId = viewer.id;
  }
  const post = await Post.findOne({ _id: req.params.postId, is_deleted: false }).lean();
  const ownerId = post && userId(post.author_id);
  const owner = ownerId && await prisma.user.findUnique({
    where: { id: ownerId },
    select: { ...publicAuthor, profile: { select: { is_private: true, account_status: true } } },
  });
  if (!post || !owner || owner.profile?.account_status !== "active") {
    return res.status(404).json({ message: "Post not found." });
  }
  if (owner.profile.is_private && req.commentViewerId !== owner.id) {
    const accepted = req.commentViewerId && await Follow.exists({
      follower_id: String(req.commentViewerId), following_id: String(owner.id), status: "accepted",
    });
    if (!accepted) return res.status(404).json({ message: "Post not found." });
  }
  const { profile, ...author } = owner;
  req.commentPost = { ...post, author };
  next();
});

async function presentComments(comments, viewerId) {
  const ids = [...new Set(comments.map((comment) => userId(comment.author_id)).filter(Boolean))];
  const authors = await prisma.user.findMany({ where: { id: { in: ids } }, select: publicAuthor });
  const byId = new Map(authors.map((author) => [String(author.id), author]));
  return comments.map((comment) => ({
    _id: String(comment._id), post_id: String(comment.post_id),
    author_id: comment.author_id, text: comment.text,
    created_at: comment.created_at, updated_at: comment.updated_at,
    author: byId.get(comment.author_id) ?? null,
    can_edit: comment.author_id === String(viewerId),
    can_delete: comment.author_id === String(viewerId),
  }));
}

router.get("/", async (req, res) => {
  const limit = req.query.limit === undefined ? 20 : Number(req.query.limit);
  if ((req.query.limit !== undefined && typeof req.query.limit !== "string") ||
      !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ message: "Limit must be an integer between 1 and 100." });
  }
  const filter = { post_id: req.commentPost._id };
  if (req.query.cursor !== undefined) {
    try {
      if (typeof req.query.cursor !== "string" || req.query.cursor.length > 512 ||
          !/^[A-Za-z0-9_-]+$/.test(req.query.cursor)) throw new Error();
      const cursor = JSON.parse(Buffer.from(req.query.cursor, "base64url").toString());
      if (!mongoose.isObjectIdOrHexString(cursor.id) || typeof cursor.date !== "string" ||
          !Number.isFinite(Date.parse(cursor.date))) throw new Error();
      const date = new Date(cursor.date);
      filter.$or = [
        { created_at: { $lt: date } },
        { created_at: date, _id: { $lt: new mongoose.Types.ObjectId(cursor.id) } },
      ];
    } catch {
      return res.status(400).json({ message: "Invalid comments cursor." });
    }
  }
  const cacheKey = `comments:${req.commentPost._id}:viewer:${req.commentViewerId ?? "anon"}:${limit}:${req.query.cursor ?? "start"}`;
  const { value: payload, hit } = await cache.getOrSet(cacheKey, 15_000, async () => {
    const [rows, total] = await Promise.all([
      Comment.find(filter).sort({ created_at: -1, _id: -1 }).limit(limit + 1).lean(),
      Comment.countDocuments({ post_id: req.commentPost._id }),
    ]);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    const nextCursor = rows.length > limit ? Buffer.from(JSON.stringify({
      id: String(last._id), date: last.created_at.toISOString(),
    })).toString("base64url") : null;
    const { _id, caption, media, type, author } = req.commentPost;
    return {
      post: { _id, caption, media, type, author },
      viewer_id: req.commentViewerId ?? null,
      comments: await presentComments(page, req.commentViewerId), total, next_cursor: nextCursor,
    };
  });
  res.set("X-Cache", hit ? "HIT" : "MISS");
  res.json(payload);
});

function validateText(req, res, next) {
  if (typeof req.body?.text !== "string" || !req.body.text.trim() || req.body.text.trim().length > 2200) {
    return res.status(400).json({ message: "Comment must contain between 1 and 2,200 characters." });
  }
  req.commentText = req.body.text.trim();
  next();
}

router.post("/", validateText, async (req, res) => {
  const comment = await Comment.create({
    post_id: req.commentPost._id, author_id: String(req.commentViewerId), text: req.commentText,
  });
  cache.delByPrefix(`comments:${req.commentPost._id}:`);
  const [result] = await presentComments([comment.toObject()], req.commentViewerId);
  res.status(201).json({ comment: result });
});

router.use("/:commentId", async (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.params.commentId)) {
    return res.status(400).json({ message: "Invalid comment ID." });
  }
  const comment = await Comment.findOne({ _id: req.params.commentId, post_id: req.commentPost._id }).lean();
  if (!comment) return res.status(404).json({ message: "Comment not found." });
  if (comment.author_id !== String(req.commentViewerId)) {
    return res.status(403).json({ message: "You can only change your own comments." });
  }
  req.commentId = comment._id;
  next();
});

router.patch("/:commentId", validateText, async (req, res) => {
  const comment = await Comment.findOneAndUpdate({
    _id: req.commentId, post_id: req.commentPost._id, author_id: String(req.commentViewerId),
  }, { $set: { text: req.commentText } }, { returnDocument: "after", runValidators: true }).lean();
  if (!comment) return res.status(404).json({ message: "Comment not found." });
  cache.delByPrefix(`comments:${req.commentPost._id}:`);
  const [result] = await presentComments([comment], req.commentViewerId);
  res.json({ comment: result });
});

router.delete("/:commentId", async (req, res) => {
  const result = await Comment.deleteOne({
    _id: req.commentId, post_id: req.commentPost._id, author_id: String(req.commentViewerId),
  });
  if (!result.deletedCount) return res.status(404).json({ message: "Comment not found." });
  cache.delByPrefix(`comments:${req.commentPost._id}:`);
  res.status(204).end();
});

// Express 5 forwards rejected async handlers here. Keep database details private.
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.status(500).json({ message: "Unable to complete the comments request. Please try again." });
});

export default router;
