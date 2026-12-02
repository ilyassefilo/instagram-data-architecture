import express from "express";
import mongoose from "mongoose";
import Like from "../models/likes.js";
import Post from "../models/posts.js";

const router = express.Router();

function getUserId(req) {
  return String(req.user?.id ?? req.user?._id ?? "");
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// GET all likes for a post (/:id where :id is post_id)
router.get("/:id", async (req, res, next) => {
  try {
    const { id: postId } = req.params;
    if (!isValidObjectId(postId)) {
      return res.status(400).json({ error: "Invalid post ID." });
    }

    const post = await Post.findOne({ _id: postId, is_deleted: false }).select("_id");
    if (!post) {
      return res.status(404).json({ error: "Post not found." });
    }

    const likes = await Like.find({ post_id: postId }).sort({ created_at: -1 });
    console.log(likes);
    
    return res.json({
      post_id: postId,
      count: likes.length,
      likes,
    });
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

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

export default router;