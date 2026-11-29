import express from "express";
import bcrypt from "bcryptjs";
import generateToken from "../utils/generateToken.js";
import mongoose from "mongoose";
import prisma from "../config/db.sql.js";
import Follow from "../models/follow.js";
import Post from "../models/posts.js";
import authMiddleWare, { optionalAuth } from "../middleware/authMiddleWare.js";
import authRoutes, { register, usernamePattern } from "./authRoutes.js";
import {
  presentProfile,
  profileAccess,
  publicUser,
} from "../utils/profileOperations.js";

const router = express.Router();
router.post("/login", async (req, res) => {
  const { username, password } = req.body ?? {};

  if (typeof username !== "string" || username.trim()==="" 
       || typeof password !== "string" || password === "" ){
    return res.status(400).json({
      message: "Username and password are required."
    });
  }

  try{
    const user = await prisma.user.findUnique({
      where: {username: username},
      include: { login_credentials: true, profile: true }
    })
    if (!user || !user.login_credentials || user.profile?.account_status !== "active"){
      return res.status(401).json({
        message: "Invalid username or password."
      })
    }

    const isMatch = await bcrypt.compare(password, user.login_credentials.password)
    if (!isMatch){
      return res.status(401).json({
        message: "Invalid username or password."
      })
    }

    const payload = {id : user.id, username: user.username};
    const token = generateToken(payload);
    return res.status(200).json({
       token
    });
  }catch (error) {
      return res.status(500).json({
        message: "Unable to log in."
      });
  }

});

router.use(authRoutes);
router.post("/", register);

// Keep this above /:id so 'me' is never parsed as a numeric user ID.
router.get("/me", authMiddleWare, (req, res) => {
  const { id, username, bio, profile_picture_url, profile } = req.user;
  res.json({
    user: {
      id,
      username,
      bio,
      profile_picture_url,
      is_private: profile.is_private,
    },
  });
});

function pagination(req, res, next) {
  const limit = req.query.limit === undefined ? 12 : Number(req.query.limit);
  const cursor = req.query.cursor;
  if (
    (req.query.limit !== undefined && typeof req.query.limit !== "string") ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (cursor !== undefined &&
      (typeof cursor !== "string" || !mongoose.isObjectIdOrHexString(cursor)))
  ) {
    return res.status(400).json({ message: "Invalid pagination parameters." });
  }
  req.page = { limit, ...(cursor ? { cursor } : {}) };
  next();
}

function pageResult(rows, limit) {
  return {
    rows: rows.slice(0, limit),
    next_cursor: rows.length > limit ? String(rows[limit - 1]._id) : null,
  };
}

router.get("/me/requests", authMiddleWare, pagination, async (req, res) => {
  const { limit, cursor } = req.page;
  const result = pageResult(
    await Follow.find({
      following_id: String(req.user.id),
      status: "pending",
      ...(cursor ? { _id: { $lt: cursor } } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean(),
    limit,
  );
  const ids = result.rows
    .map((row) => Number(row.follower_id))
    .filter(Number.isSafeInteger);
  const users = await prisma.user.findMany({
    where: { id: { in: ids }, profile: { account_status: "active" } },
    select: publicUser,
  });
  const byId = new Map(users.map((user) => [String(user.id), user]));
  res.json({
    users: result.rows.map((row) => byId.get(row.follower_id)).filter(Boolean),
    next_cursor: result.next_cursor,
  });
});

router.param("id", async (req, res, next, value) => {
  const id = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid user ID." });
  }
  const user = await prisma.user.findUnique({
    where: { id },
    include: { profile: true },
  });
  if (user?.profile?.account_status !== "active")
    return res.status(404).json({ message: "User not found." });
  req.profileUser = user;
  next();
});

router.get("/:id", optionalAuth, async (req, res) => {
  res.json({
    user: await presentProfile(req.profileUser, req.user?.id),
    viewer_id: req.user?.id ?? null,
  });
});

router.patch("/:id", authMiddleWare, async (req, res) => {
  if (req.user.id !== req.profileUser.id)
    return res
      .status(403)
      .json({ message: "You can only edit your own profile." });
  const body = req.body;
  const allowed = ["username", "bio", "profile_picture_url", "is_private"];
  if (
    !body ||
    Array.isArray(body) ||
    !Object.keys(body).length ||
    Object.keys(body).some((key) => !allowed.includes(key))
  ) {
    return res
      .status(400)
      .json({
        message:
          "Only username, bio, profile picture URL and privacy can be updated.",
      });
  }
  const data = {};
  if (body.username !== undefined) {
    if (
      typeof body.username !== "string" ||
      !usernamePattern.test(body.username.trim())
    ) {
      return res
        .status(400)
        .json({
          message:
            "Username must be 3–30 letters, numbers, underscores or periods.",
        });
    }
    data.username = body.username.trim();
  }
  if (body.bio !== undefined) {
    if (typeof body.bio !== "string" || body.bio.length > 150)
      return res
        .status(400)
        .json({ message: "Bio must be at most 150 characters." });
    data.bio = body.bio.trim();
  }
  if (body.profile_picture_url !== undefined) {
    const value = body.profile_picture_url;
    let valid = typeof value === "string" && value.length <= 2048;
    if (valid && value.trim()) {
      try {
        const url = new URL(value.trim());
        valid =
          ["https:", "http:"].includes(url.protocol) &&
          !url.username &&
          !url.password;
      } catch {
        valid = false;
      }
    }
    if (!valid)
      return res
        .status(400)
        .json({
          message: "Profile picture must be an HTTP or HTTPS image URL.",
        });
    data.profile_picture_url = value.trim() || null;
  }
  if (body.is_private !== undefined) {
    if (typeof body.is_private !== "boolean")
      return res
        .status(400)
        .json({ message: "Privacy must be true or false." });
    data.profile = { update: { is_private: body.is_private } };
  }
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data,
    include: { profile: true },
  });
  res.json({
    user: await presentProfile(user, req.user.id),
    viewer_id: req.user.id,
  });
});

async function requireVisibleProfile(req, res, next) {
  const access = await profileAccess(req.profileUser, req.user?.id);
  if (!access.can_view_posts)
    return res
      .status(403)
      .json({
        message:
          "This account is private. Follow to see their posts and connections.",
      });
  next();
}

router.get(
  "/:id/posts",
  optionalAuth,
  requireVisibleProfile,
  pagination,
  async (req, res) => {
    const { limit, cursor } = req.page;
    const result = pageResult(
      await Post.find({
        author_id: String(req.profileUser.id),
        is_deleted: false,
        ...(cursor ? { _id: { $lt: cursor } } : {}),
      })
        .sort({ _id: -1 })
        .limit(limit + 1)
        .lean(),
      limit,
    );
    res.json({ posts: result.rows, next_cursor: result.next_cursor });
  },
);

for (const kind of ["followers", "following"]) {
  router.get(
    `/:id/${kind}`,
    optionalAuth,
    requireVisibleProfile,
    pagination,
    async (req, res) => {
      const { limit, cursor } = req.page;
      const matchKey = kind === "followers" ? "following_id" : "follower_id";
      const userKey = kind === "followers" ? "follower_id" : "following_id";
      const result = pageResult(
        await Follow.find({
          [matchKey]: String(req.profileUser.id),
          status: "accepted",
          ...(cursor ? { _id: { $lt: cursor } } : {}),
        })
          .sort({ _id: -1 })
          .limit(limit + 1)
          .lean(),
        limit,
      );
      const ids = result.rows
        .map((row) => Number(row[userKey]))
        .filter(Number.isSafeInteger);
      const users = await prisma.user.findMany({
        where: { id: { in: ids }, profile: { account_status: "active" } },
        select: publicUser,
      });
      const byId = new Map(users.map((user) => [String(user.id), user]));
      res.json({
        users: result.rows.map((row) => byId.get(row[userKey])).filter(Boolean),
        next_cursor: result.next_cursor,
      });
    },
  );
}

//Follow route

router.post("/:id/follow", authMiddleWare, async(req, res) => {
  const followerId = req.user.id;
  const followingId = Number(req.params.id);

  if (!Number.isSafeInteger(followingId) || followingId <= 0){
    return res.status(400).json({
      message: "Invalid target user ID."
    });
  }

  if (!Number.isSafeInteger(followerId) || followerId <= 0){
    return res.status(401).json({
      message: "Invalid authenticated user."
    });
  }

  if (followerId === followingId){
    return res.status(400).json({
      message: "You cannot follow yourself."
    });
  }

  try{
    const follower = await prisma.user.findUnique({
      where:{ id: followerId }
    });

    const targetUser = await prisma.user.findUnique({
      where: { id: followingId },
      include: { profile: true }
    });

    if (!follower){
      return res.status(401).json({
        message: "Invalid authenticated user."
      });
    }

    if (!targetUser){
      return res.status(404).json({
        message: "Target user not found."
      });
    }

    const existingFollow = await Follow.findOne(
        {follower_id: String(followerId),
      following_id: String(followingId)});
    
    if (existingFollow){
      return res.status(409).json({
        message: "Follow relationship already exists."
      });
    }

    if (!targetUser.profile){
      return res.status(409).json({
        message: "Target profile is unavailable."
      });
    }

    const status = targetUser.profile.is_private
    ? "pending"
    : "accepted";

    const newFollow = await Follow.create({
      follower_id: String(followerId),
      following_id: String(followingId),
      status,
      accepted_at: status === "accepted" ? new Date() : undefined
    });

    return res.status(201).json({
      newFollow
    });

  }catch (error){
    if (error.code === 11000){
      return res.status(409).json({
        message: "Follow relationship already exists."
      })
    }

    return res.status(500).json({
      message: "Unable to follow user."
    });
  }

})

//Unfollow route
router.delete("/:id/follow", authMiddleWare, async(req, res)=> {
  const followerId = req.user.id;
  const followingId = Number(req.params.id);

  if (!Number.isSafeInteger(followingId) || followingId <= 0){
    return res.status(400).json({
      message: "Invalid target user ID."
    });
  }

  if (!Number.isSafeInteger(followerId) || followerId <= 0){
    return res.status(401).json({
      message: "Invalid authenticated user."
    });
  }

  if (followerId === followingId){
    return res.status(400).json({
      message: "You cannot unfollow yourself."
    });
  }
  try{
    const authenticated_user = await prisma.user.findUnique({
      where:{ id: followerId }
    });

    if(!authenticated_user){
      return res.status(401).json({
        message: "Invalid authenticated user."
      });
    }

    const deletedFollow = await Follow.findOneAndDelete({
      follower_id: String(followerId),
      following_id: String(followingId)
    });

    if (!deletedFollow){
      return res.status(404).json({
        message: "Follow relationship not found."
      });
    }
    return res.status(200).json({
      message: "Follow relationship removed."
    });
  }catch (error){
    return res.status(500).json({
      message: "Unable to unfollow user."
    });
  }
})



// The authenticated recipient can accept/decline only requests addressed to them.
router.patch("/:id/request", authMiddleWare, async (req, res) => {
  if (!["accept", "decline"].includes(req.body?.action))
    return res.status(400).json({ message: "Choose accept or decline." });
  const filter = {
    follower_id: String(req.profileUser.id),
    following_id: String(req.user.id),
    status: "pending",
  };
  const result =
    req.body.action === "accept"
      ? await Follow.findOneAndUpdate(
          filter,
          { $set: { status: "accepted", accepted_at: new Date() } },
          { returnDocument: "after" },
        )
      : await Follow.findOneAndDelete(filter);
  if (!result)
    return res.status(404).json({ message: "Follow request not found." });
  res.json({
    message:
      req.body.action === "accept"
        ? "Follow request accepted."
        : "Follow request declined.",
  });
});

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === "P2002")
    return res.status(409).json({ message: "That username is already taken." });
  if (error.code === 11000)
    return res
      .status(409)
      .json({
        message: "Follow relationship already exists. Refresh the profile.",
      });
  res
    .status(500)
    .json({
      message: "Unable to complete the profile request. Please try again.",
    });
});

export default router;
