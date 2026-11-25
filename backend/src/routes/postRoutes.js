import express from "express";
import Post from "../models/posts.js";
import mongoose from "mongoose";
import authMiddleWare, { optionalAuth } from "../middleware/authMiddleWare.js";
import prisma from "../config/db.sql.js";
import { profileAccess } from "../utils/profileOperations.js";

const router = express.Router();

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

router.post("/", authMiddleWare, async(req, res) => {
    const authorId = req.user.id;
    const {type, caption, media} = req.body ?? {} ;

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

    try{
        const author = await prisma.user.findUnique({
            where: {id: authorId}
        });

        if (!author){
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

export default router;
