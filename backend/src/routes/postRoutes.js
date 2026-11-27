import express from "express";
import Post from "../models/posts.js";
import mongoose from "mongoose";
import authMiddleWare, { optionalAuth } from "../middleware/authMiddleWare.js";
import prisma from "../config/db.sql.js";
import Like from "../models/likes.js";
import { profileAccess } from "../utils/profileOperations.js";
import { upload } from "../middleware/upload.js";
import { unlink } from "node:fs/promises";
import path from "node:path";

const router = express.Router();

async function cleanupUploads(files = []) {
  await Promise.allSettled(
    files.map((file) => unlink(file.path))
  );
}

router.get("/:id", optionalAuth, async(req, res) => {
    const {id} = req.params;

    if (!mongoose.isObjectIdOrHexString(id)) {
        return res.status(400).json({
            message: "Invalid post ID."
        });
    }

    try {
        const post = await Post.findOne({
            _id : id,
            is_deleted : false
        });

        if (!post){
            return res.status(404).json({
                message: "Post not found."
        });
        }
        const ownerId = Number(post.author_id);
        const owner = Number.isSafeInteger(ownerId) && await prisma.user.findUnique({
            where: { id: ownerId }, include: { profile: true },
        });
        if (owner?.profile?.account_status !== "active" ||
            !(await profileAccess(owner, req.user?.id)).can_view_posts) {
            return res.status(404).json({ message: "Post not found." });
        }
        return res.json(post);

    }catch (error){
        return res.status(500).json({
            message: "Unable to retrieve post."
        })
    }
});

router.post("/", authMiddleWare, upload.array("media", 10), async (req, res) => {

    const authorId = req.user.id;
    const { type, caption } = req.body ?? {};
    const media = (req.files ?? []).map(
    (file) => `/uploads/${file.filename}`
    );

    //type validation
    if (typeof type !== "string" || !["image","carousel", "reel"].includes(type)) {
        await cleanupUploads(req.files);

        return res.status(400).json({
            message: "Invalid post type."
        });
    }

    //caption validation
    if (caption !== undefined && typeof caption !== "string") {
        await cleanupUploads(req.files);

        return res.status(400).json({
            message: "Caption must be a string."
        });
    }

    //media validation
    if (media.length === 0) {
        await cleanupUploads(req.files);

        return res.status(400).json({
            message: "At least one media file is required."
        });
    }

    try{
        const author = await prisma.user.findUnique({
            where: {id: authorId}
        });

        if (!author){
            await cleanupUploads(req.files);

            return res.status(401).json({
                message: "Invalid authenticated user."
        });
        }

        const newPost = await Post.create({
            author_id: String(author.id),
            type,
            caption,
            media
        });

        return res.status(201).json(newPost)

    }catch (error){
        await cleanupUploads(req.files);

        return res.status(500).json({
            message: "Unable to create post."
        })
    }

});

router.put("/:id", authMiddleWare, async(req, res) => {
    const {id} = req.params;
    const authorId = req.user.id;
    const {type, caption, media} = req.body ?? {} ;

    if (!mongoose.isObjectIdOrHexString(id)) {
        return res.status(400).json({
            message: "Invalid post ID."
        });
    }

    try{
        const post = await Post.findOne({
            _id : id,
            is_deleted : false
        });

        if (!post){
            return res.status(404).json({
                message: "Post not found."
        });
        }
        if (post.author_id !== String(authorId)){
            return res.status(403).json({
                message: "You cannot modify this post."
        });
        }
        //type validation
        if (typeof type !== "string" || !["image","carousel", "reel"].includes(type)) {
            return res.status(400).json({
                message: "Invalid post type."
            });
        }

        //caption validation
        if (caption !== undefined && typeof caption !== "string") {
            return res.status(400).json({
                message: "Caption must be a string."
            });
        }

        //media validation
        if (media !== undefined &&
            (
                !Array.isArray(media) ||
                !media.every((item) =>
                    typeof item === "string" && item.trim() !== ""
                )
            )){
            return res.status(400).json({
                message: "Media must be an array of non-empty strings."
            });
        }
        post.type = type;
        post.caption = caption ?? "";
        post.media = media ?? [];
        post.updated_at = new Date();

        await post.save();

        return res.status(200).json(post);

    }catch (error){
        return res.status(500).json({
            message: "Unable to update post."
        })
    }
})

router.delete("/:id", authMiddleWare, async(req, res) =>{
    const { id } = req.params;
    const authorId = req.user.id;

    if (!mongoose.isObjectIdOrHexString(id)) {
        return res.status(400).json({
            message: "Invalid post ID."
        });
    }

    try{
        const post = await Post.findOne({
            _id : id,
            is_deleted : false
        });

        if (!post){
            return res.status(404).json({
                message: "Post not found."
        });
        }

        if (post.author_id !== String(authorId)){
            return res.status(403).json({
                message: "You cannot delete this post."
        });
        }
        post.is_deleted = true;
        post.updated_at = new Date();

        await post.save();

        return res.status(200).json({
            message: "Post deleted successfully."
        })

    }catch (error) {
        return res.status(500).json({
            message: "Unable to delete post."
        })
    }

});


// POST /api/posts — Create a post (accepts multipart/form-data for media via the storage middleware, verifies author in SQL, saves post data in NoSQL).

// GET /api/posts — Feed endpoint (fetches recent posts from Mongoose).
// ATTENTION MN PAGINATION 5ASNI GROUP DYAL VIDS MACHI KOLCHI ()

// GET /api/posts/:id — Get a specific post with its embedded comments/likes.

// DELETE /api/posts/:id

// Likes
router.post("/:id/like", authMiddleWare, async(req, res) => {
    const {id} = req.params;
    const userId = req.user.id;

    if (!mongoose.isObjectIdOrHexString(id)) {
        return res.status(400).json({
            message: "Invalid post ID."
        });
    }

    if (!Number.isSafeInteger(userId) || userId <= 0){
        return res.status(401).json({
        message: "Invalid authenticated user."
        });
    }

  try{
    const user = await prisma.user.findUnique({
      where:{ id: userId }
    });

    if (!user){
      return res.status(401).json({
        message: "Invalid authenticated user."
      });
    }

    const post = await Post.findOne(
        {_id: id,
        is_deleted: false});

    if (!post){
      return res.status(404).json({
        message: "Post not found."
      });
    }

    const newLike = await Like.create({
      post_id: post._id,
      user_id: String(userId),
    });

    return res.status(201).json({
      newLike
    });

  }catch (error){
    if (error.code === 11000){
      return res.status(409).json({
        message: "You have already liked this post."
      })
    }

    return res.status(500).json({
      message: "Unable to like post."
    });
  }
})

// Unlike
router.delete("/:id/like",authMiddleWare, async(req, res) =>{
    const {id} = req.params;
    const userId = req.user.id;

    if (!mongoose.isObjectIdOrHexString(id)) {
        return res.status(400).json({
            message: "Invalid post ID."
        });
    }

    if (!Number.isSafeInteger(userId) || userId <= 0){
        return res.status(401).json({
        message: "Invalid authenticated user."
        });
    }

    try{
        const user = await prisma.user.findUnique({
        where:{ id: userId }
        });

        if (!user){
        return res.status(401).json({
            message: "Invalid authenticated user."
        });
        }

        const post = await Post.findOne(
            {_id: id,
            is_deleted: false});

        if (!post){
        return res.status(404).json({
            message: "Post not found."
        });
        }

        const deletedLike = await Like.findOneAndDelete({
            post_id: post._id,
            user_id: String(userId)
        });

        if (!deletedLike){
            return res.status(404).json({
                message: "You have not liked this post."
            });
        }
        return res.status(200).json({
            message: "Like removed successfully."
        });

    }catch (error){
        return res.status(500).json({
            message: "Unable to unlike post."
        });
    }
})

router.get("/:id/media/:index", optionalAuth, async (req, res) => {
  const { id, index } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({
        message: "Invalid post ID."
    });
    }

    if (!/^(0|[1-9]\d*)$/.test(index)) {
    return res.status(400).json({
        message: "Invalid media index."
    });
    }

    const mediaIndex = Number(index);

    if (!Number.isSafeInteger(mediaIndex)) {
    return res.status(400).json({
        message: "Invalid media index."
    });
    }

    try {
  const post = await Post.findOne({
    _id: id,
    is_deleted: false
  });

  if (!post) {
    return res.status(404).json({
      message: "Post not found."
    });
  }

  const ownerId = Number(post.author_id);

  const owner = Number.isSafeInteger(ownerId) && ownerId > 0
    ? await prisma.user.findUnique({
        where: { id: ownerId },
        include: { profile: true }
      })
    : null;

  if (
    owner?.profile?.account_status !== "active" ||
    !(await profileAccess(owner, req.user?.id)).can_view_posts
  ) {
    return res.status(404).json({
      message: "Post not found."
    });
  }

  const mediaPath = post.media[mediaIndex];

const match = typeof mediaPath === "string"
  ? /^\/uploads\/(\d+-\d+\.(?:jpg|jpeg|png|webp|mp4|webm|mov))$/i.exec(mediaPath)
  : null;

if (!match) {
  return res.status(404).json({
    message: "Media not found."
  });
}

res.setHeader("Cache-Control", "private, no-store");
res.setHeader("X-Content-Type-Options", "nosniff");

return res.sendFile(
  match[1],
  {
    root: path.resolve("uploads"),
    dotfiles: "deny"
  },
  (error) => {
    if (!error) return;

    if (res.headersSent) {
      return res.destroy();
    }

    return res.status(error.statusCode === 404 ? 404 : 500).json({
      message: error.statusCode === 404
        ? "Media not found."
        : "Unable to retrieve media."
    });
  }
);

} catch (error) {
  return res.status(500).json({
    message: "Unable to retrieve media."
  });
}
});

export default router;