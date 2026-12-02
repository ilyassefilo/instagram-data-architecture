import express from "express";
import prisma from "../config/db.sql.js";
import bcrypt from "bcryptjs";
import generateToken from "../utils/generateToken.js";
import Follow from "../models/follow.js";
import authMiddleWare from "../middleware/authMiddleWare.js";

import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import multer from "multer";
import sharp from "sharp";
import { addUsernameToBloom } from "../utils/reserveUsername.js"; // adjust if named differently
import {
  encodeMongoCursor,
  parseLimit,
  parseMongoCursor,
  parseNumericCursor,
} from "../utils/pagination.js";
import cache from "../utils/cache.js";

const router = express.Router();

const publicUserSelect = {
  id: true,
  username: true,
  bio: true,
  profile_picture_url: true,
  profile: {
    select: {
      user_id: true,
      account_status: true,
      posts_count: true,
      followers_count: true,
      following_count: true,
      is_private: true,
    },
  },
};

// Paginated list/search of users
router.get("/", authMiddleWare, async (req, res) => {
  const { limit, error: limitError } = parseLimit(req.query.limit);
  if (limitError) {
    return res.status(400).json({ message: limitError });
  }

  const { cursorId, error: cursorError } = parseNumericCursor(req.query.cursor);
  if (cursorError) {
    return res.status(400).json({ message: cursorError });
  }

  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const where = {
    ...(search ? { username: { contains: search } } : {}),
    ...(cursorId ? { id: { gt: cursorId } } : {}),
  };

  try {
    const cacheKey = `users:list:${limit}:${cursorId ?? "start"}:${search.toLowerCase()}`;
    const { value: payload, hit } = await cache.getOrSet(cacheKey, 20_000, async () => {
      const [rows, total] = await Promise.all([
        prisma.user.findMany({
          where,
          select: publicUserSelect,
          orderBy: { id: "asc" },
          take: limit + 1,
        }),
        prisma.user.count({
          where: search ? { username: { contains: search } } : undefined,
        }),
      ]);

      const users = rows.slice(0, limit);
      const last = users.at(-1);
      const next_cursor = rows.length > limit && last ? String(last.id) : null;

      return {
        users,
        total,
        limit,
        next_cursor,
      };
    });

    res.set("X-Cache", hit ? "HIT" : "MISS");
    return res.status(200).json(payload);
  } catch (error) {
    console.error("[GET /users error]:", error);
    return res.status(500).json({ message: "Unable to fetch users." });
  }
});

// Paginated list of users the authenticated viewer is not following yet
router.get("/suggestions", authMiddleWare, async (req, res) => {
  const viewerId = Number(req.user?.id);
  if (!Number.isSafeInteger(viewerId) || viewerId <= 0) {
    return res.status(401).json({ message: "Invalid authenticated user." });
  }

  const { limit, error: limitError } = parseLimit(req.query.limit);
  if (limitError) {
    return res.status(400).json({ message: limitError });
  }

  const { cursorId, error: cursorError } = parseNumericCursor(req.query.cursor);
  if (cursorError) {
    return res.status(400).json({ message: cursorError });
  }

  try {
    const cacheKey = `users:suggestions:viewer:${viewerId}:${limit}:${cursorId ?? "start"}`;
    const { value: payload, hit } = await cache.getOrSet(cacheKey, 20_000, async () => {
      const followingDocs = await Follow.find({
        follower_id: String(viewerId),
      })
        .select("following_id -_id")
        .lean();

      const excludedIds = [
        viewerId,
        ...followingDocs
          .map((doc) => Number(doc.following_id))
          .filter((id) => Number.isSafeInteger(id) && id > 0),
      ];

      const baseWhere = {
        id: { notIn: excludedIds },
      };

      const pageWhere = cursorId
        ? { id: { notIn: excludedIds, gt: cursorId } }
        : baseWhere;

      const [rows, total] = await Promise.all([
        prisma.user.findMany({
          where: pageWhere,
          select: publicUserSelect,
          orderBy: { id: "asc" },
          take: limit + 1,
        }),
        prisma.user.count({ where: baseWhere }),
      ]);

      const users = rows.slice(0, limit);
      const last = users.at(-1);
      const next_cursor = rows.length > limit && last ? String(last.id) : null;

      return {
        users,
        total,
        limit,
        next_cursor,
      };
    });

    res.set("X-Cache", hit ? "HIT" : "MISS");
    return res.status(200).json(payload);
  } catch (error) {
    console.error("[GET /users/suggestions error]:", error);
    return res.status(500).json({ message: "Unable to fetch user suggestions." });
  }
});

router.post("/login", async (req, res) => {
  const { username, password } = req.body ?? {};

  if (
    typeof username !== "string" ||
    username.trim() === "" ||
    typeof password !== "string" ||
    password === ""
  ) {
    return res.status(400).json({
      message: "Username and password are required.",
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { username: username },
      include: { login_credentials: true },
    });
    if (!user || !user.login_credentials) {
      return res.status(401).json({
        message: "Invalid username or password.",
      });
    }

    const isMatch = await bcrypt.compare(
      password,
      user.login_credentials.password,
    );
    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid username or password.",
      });
    }

    const payload = { id: user.id, username: user.username };
    const token = generateToken(payload);
    return res.status(200).json({
      token,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Unable to log in.",
    });
  }
});
// buidling a bloom filter that checks if the user is already following another user or not
// buidling a bloom filter that checks if the username is free for usage
// but there is a limit the user chould lock the username if for 2 min if he want to use it ?
router.get("/check-username/:username", async (req, res) => {
  const { username } = req.params;

  try {
    const user = await prisma.user.findUnique({
      where: { username },
    });

    return res.status(200).json({
      isAvailable: !user,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Unable to check username availability.",
    });
  }
});

router.post("/:id/follow", authMiddleWare, async (req, res) => {
  const followerId = Number(req.user?.id);
  const followingId = Number(req.params.id);

  if (!Number.isSafeInteger(followingId) || followingId <= 0) {
    return res.status(400).json({
      message: "Invalid target user ID.",
    });
  }

  if (!Number.isSafeInteger(followerId) || followerId <= 0) {
    return res.status(401).json({
      message: "Invalid authenticated user.",
    });
  }

  if (followerId === followingId) {
    return res.status(400).json({
      message: "You cannot follow yourself.",
    });
  }

  try {
    const [follower, targetUser] = await Promise.all([
      prisma.user.findUnique({
        where: { id: followerId },
      }),
      prisma.user.findUnique({
        where: { id: followingId },
      }),
    ]);

    if (!follower) {
      return res.status(401).json({
        message: "Invalid authenticated user.",
      });
    }

    if (!targetUser) {
      return res.status(404).json({
        message: "Target user not found.",
      });
    }

    const followerKey = String(followerId);
    const followingKey = String(followingId);

    const existingFollow = await Follow.findOne({
      follower_id: followerKey,
      following_id: followingKey,
    });

    if (existingFollow) {
      return res.status(409).json({
        message: "Follow relationship already exists.",
      });
    }

    const newFollow = await Follow.create({
      follower_id: followerKey,
      following_id: followingKey,
      status: "accepted",
      accepted_at: new Date(),
    });

    try {
      await Promise.all([
        prisma.profile.update({
          where: { user_id: followingId },
          data: {
            followers_count: { increment: 1 },
          },
        }),
        prisma.profile.update({
          where: { user_id: followerId },
          data: {
            following_count: { increment: 1 },
          },
        }),
      ]);
    } catch (counterError) {
      await Follow.deleteOne({ _id: newFollow._id }).catch(() => {});
      throw counterError;
    }

    console.log("New follow relationship created:", newFollow);
    cache.delByPrefix(`profile:${followingId}:`);
    cache.delByPrefix(`profile:${followerId}:`);
    cache.delByPrefix(`user:${followingId}:`);
    cache.delByPrefix(`user:${followerId}:`);
    cache.delByPrefix(`followers:${followingId}:`);
    cache.delByPrefix(`following:${followerId}:`);
    cache.delByPrefix(`users:suggestions:viewer:${followerId}:`);
    return res.status(201).json({
      newFollow,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        message: "Follow relationship already exists.",
      });
    }

    return res.status(500).json({
      message: "Unable to follow user.",
    });
  }
});
//Unfollow route
router.delete("/:id/follow", authMiddleWare, async (req, res) => {
  const followerId = req.user.id;
  const followingId = Number(req.params.id);

  if (!Number.isSafeInteger(followingId) || followingId <= 0) {
    return res.status(400).json({
      message: "Invalid target user ID.",
    });
  }

  if (!Number.isSafeInteger(followerId) || followerId <= 0) {
    return res.status(401).json({
      message: "Invalid authenticated user.",
    });
  }

  if (followerId === followingId) {
    return res.status(400).json({
      message: "You cannot unfollow yourself.",
    });
  }
  try {
    const authenticated_user = await prisma.user.findUnique({
      where: { id: followerId },
    });

    if (!authenticated_user) {
      return res.status(401).json({
        message: "Invalid authenticated user.",
      });
    }

    const deletedFollow = await Follow.findOneAndDelete({
      follower_id: String(followerId),
      following_id: String(followingId),
    });

    if (!deletedFollow) {
      return res.status(404).json({
        message: "Follow relationship not found.",
      });
    }

    if (deletedFollow.status === "accepted") {
      await Promise.all([
        prisma.profile.updateMany({
          where: { user_id: followingId, followers_count: { gt: 0 } },
          data: { followers_count: { decrement: 1 } },
        }),
        prisma.profile.updateMany({
          where: { user_id: followerId, following_count: { gt: 0 } },
          data: { following_count: { decrement: 1 } },
        }),
      ]);
    }

    cache.delByPrefix(`profile:${followingId}:`);
    cache.delByPrefix(`profile:${followerId}:`);
    cache.delByPrefix(`user:${followingId}:`);
    cache.delByPrefix(`user:${followerId}:`);
    cache.delByPrefix(`followers:${followingId}:`);
    cache.delByPrefix(`following:${followerId}:`);
    cache.delByPrefix(`users:suggestions:viewer:${followerId}:`);

    return res.status(200).json({
      message: "Follow relationship removed.",
    });
  } catch (error) {
    return res.status(500).json({
      message: "Unable to unfollow user.",
    });
  }
});

async function getPaginatedFollowList({ targetId, viewerId, direction, limit, rawCursor }) {
  const { filter: cursorFilter, error: cursorError } = parseMongoCursor(rawCursor);
  if (cursorError) {
    return { status: 400, body: { message: cursorError } };
  }

  const targetProfile = await prisma.profile.findFirst({
    where: { user_id: targetId },
    select: { user_id: true, is_private: true },
  });

  if (!targetProfile) {
    return { status: 404, body: { message: "User Not Found!" } };
  }

  if (targetProfile.is_private && viewerId !== targetId) {
    const isAccepted = await Follow.exists({
      follower_id: String(viewerId),
      following_id: String(targetId),
      status: "accepted",
    });
    if (!isAccepted) {
      return { status: 403, body: { message: "This account is private." } };
    }
  }

  const isFollowers = direction === "followers";
  const baseFilter = isFollowers
    ? { following_id: String(targetId), status: "accepted" }
    : { follower_id: String(targetId), status: "accepted" };

  const cachePrefix = isFollowers ? `followers:${targetId}` : `following:${targetId}`;
  const cacheKey = `${cachePrefix}:${limit}:${rawCursor ?? "start"}`;

  const { value: payload, hit } = await cache.getOrSet(cacheKey, 20_000, async () => {
    const queryFilter = cursorFilter ? { ...baseFilter, ...cursorFilter } : baseFilter;
    const [rows, total] = await Promise.all([
      Follow.find(queryFilter).sort({ created_at: -1, _id: -1 }).limit(limit + 1).lean(),
      Follow.countDocuments(baseFilter),
    ]);

    const page = rows.slice(0, limit);
    const last = page.at(-1);
    const next_cursor = rows.length > limit && last ? encodeMongoCursor(last) : null;

    const userIds = page
      .map((doc) => Number(isFollowers ? doc.follower_id : doc.following_id))
      .filter((id) => Number.isSafeInteger(id) && id > 0);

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

    const byId = new Map(users.map((u) => [String(u.id), u]));
    const items = page
      .map((doc) => {
        const key = String(isFollowers ? doc.follower_id : doc.following_id);
        const user = byId.get(key);
        return user ? { ...user, followed_at: doc.accepted_at ?? doc.created_at } : null;
      })
      .filter(Boolean);

    return isFollowers
      ? { followers: items, total, next_cursor }
      : { following: items, total, next_cursor };
  });

  return { status: 200, body: payload, hit };
}

router.get("/:id/followers", authMiddleWare, async (req, res) => {
  const targetId = Number(req.params.id);
  const viewerId = Number(req.user?.id);
  if (!Number.isSafeInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ message: "Invalid user ID." });
  }
  if (!Number.isSafeInteger(viewerId) || viewerId <= 0) {
    return res.status(401).json({ message: "Invalid authenticated user." });
  }

  const { limit, error: limitError } = parseLimit(req.query.limit);
  if (limitError) {
    return res.status(400).json({ message: limitError });
  }

  try {
    const result = await getPaginatedFollowList({
      targetId,
      viewerId,
      direction: "followers",
      limit,
      rawCursor: req.query.cursor,
    });
    if (result.hit !== undefined) res.set("X-Cache", result.hit ? "HIT" : "MISS");
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("[GET /:id/followers error]:", error);
    return res.status(500).json({ message: "Unable to fetch followers." });
  }
});

router.get("/:id/following", authMiddleWare, async (req, res) => {
  const targetId = Number(req.params.id);
  const viewerId = Number(req.user?.id);
  if (!Number.isSafeInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ message: "Invalid user ID." });
  }
  if (!Number.isSafeInteger(viewerId) || viewerId <= 0) {
    return res.status(401).json({ message: "Invalid authenticated user." });
  }

  const { limit, error: limitError } = parseLimit(req.query.limit);
  if (limitError) {
    return res.status(400).json({ message: limitError });
  }

  try {
    const result = await getPaginatedFollowList({
      targetId,
      viewerId,
      direction: "following",
      limit,
      rawCursor: req.query.cursor,
    });
    if (result.hit !== undefined) res.set("X-Cache", result.hit ? "HIT" : "MISS");
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("[GET /:id/following error]:", error);
    return res.status(500).json({ message: "Unable to fetch following." });
  }
});

// RETRIEVE SPECIFIC USER PROFILE
router.get("/profile/:id", authMiddleWare, async (req, res) => {
  const targetId = Number(req.params.id);
  const viewerId = Number(req.user?.id);

  if (!Number.isSafeInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ message: "Invalid user ID." });
  }

  if (!Number.isSafeInteger(viewerId) || viewerId <= 0) {
    return res.status(401).json({ message: "Invalid authenticated user." });
  }

  try {
    const cacheKey = `profile:${targetId}:viewer:${viewerId}`;
    const { value: payload, hit } = await cache.getOrSet(cacheKey, 20_000, async () => {
      const user = await prisma.profile.findFirst({
        where: {
          user_id: targetId,
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              bio: true,
              profile_picture_url: true,
            },
          },
        },
      });

      if (!user) {
        return null;
      }

      let isFollowing = false;
      let followStatus = null;

      if (viewerId !== targetId) {
        const followDoc = await Follow.findOne({
          follower_id: String(viewerId),
          following_id: String(targetId),
        }).lean();
        followStatus = followDoc?.status ?? null;
        isFollowing = followStatus === "accepted";
      }

      return {
        user: {
          ...user,
          is_following: isFollowing,
          follow_status: followStatus,
        },
        is_following: isFollowing,
        follow_status: followStatus,
      };
    });

    if (!payload) {
      cache.del(cacheKey);
      return res.status(404).json({ message: "User Not Found!" });
    }

    res.set("X-Cache", hit ? "HIT" : "MISS");
    return res.json(payload);
  } catch (error) {
    console.error("[GET /profile/:id error]:", error);
    return res.status(500).json({ message: "Unable to fetch user profile." });
  }
});

router.get("/:id", authMiddleWare, async (req, res) => {
  const targetId = Number(req.params.id);
  const viewerId = Number(req.user?.id);

  if (!Number.isSafeInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ message: "Invalid user ID." });
  }

  if (!Number.isSafeInteger(viewerId) || viewerId <= 0) {
    return res.status(401).json({ message: "Invalid authenticated user." });
  }

  try {
    const cacheKey = `user:${targetId}:viewer:${viewerId}`;
    const { value: payload, hit } = await cache.getOrSet(cacheKey, 20_000, async () => {
      const user = await prisma.user.findFirst({
        where: { id: targetId },
        select: publicUserSelect,
      });

      if (!user) {
        return null;
      }

      let isFollowing = false;
      let followStatus = null;

      if (viewerId !== targetId) {
        const followDoc = await Follow.findOne({
          follower_id: String(viewerId),
          following_id: String(targetId),
        }).lean();
        followStatus = followDoc?.status ?? null;
        isFollowing = followStatus === "accepted";
      }

      return {
        user,
        isFollowing,
        is_following: isFollowing,
        follow_status: followStatus,
      };
    });

    if (!payload) {
      cache.del(cacheKey);
      return res.status(404).json({ message: "User Not Found!" });
    }

    res.set("X-Cache", hit ? "HIT" : "MISS");
    return res.json(payload);
  } catch (error) {
    console.error("[GET /:id error]:", error);
    return res.status(500).json({ message: "Unable to fetch user." });
  }
});
// CREATE NEW USER
router.post("/", async (req, res) => {
  const { username, email, password, phone_number } = req.body;

  try {
    const passwordHashed = bcrypt.hashSync(password, 10);

    // Prisma nested write: Creates the user, profile, and login credentials together
    const newUser = await prisma.user.create({
      data: {
        username,
        profile: { create: {} },
        login_credentials: {
          create: {
            email,
            password: passwordHashed,
            phone_number,
          },
        },
      },
      include: {
        profile: true,
        login_credentials: true,
      },
    });

    /* 

    const token = generateToken({ username, phone_number });
    return res.status(201).json({ token });
    
    */

    cache.delByPrefix("users:list:");
    cache.delByPrefix("users:suggestions:");

    res
      .status(201)
      .json({ message: "User registered successfully", userId: newUser.id });
  } catch (error) {
    res.status(503).json({ error: error.message });
  }
});

// MODIFY THE DATA OF SPECIFC USER


const AVATAR_DIR = path.resolve("uploads/avatars");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error("Only JPEG, PNG, WebP, or AVIF images are allowed."));
    }
    cb(null, true);
  },
});

async function saveCleanAvatar(buffer) {
  await fs.mkdir(AVATAR_DIR, { recursive: true });

  const fileName = `${crypto.randomUUID()}.webp`;
  const diskPath = path.join(AVATAR_DIR, fileName);

  // Re-encoding with sharp strips EXIF/GPS/device metadata by default
  await sharp(buffer)
    .rotate() // honors orientation before stripping metadata
    .resize(512, 512, { fit: "cover", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toFile(diskPath);

  return `/uploads/avatars/${fileName}`;
}

function parseBoolean(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
  }
  return null;
}

router.patch(
  "/:id",
  authMiddleWare,
  upload.single("pfp"),
  async (req, res) => {
    const targetId = Number(req.params.id);
    const actorId = Number(req.user?.id);

    if (!Number.isSafeInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ message: "Invalid user ID." });
    }

    if (!Number.isSafeInteger(actorId) || actorId <= 0) {
      return res.status(401).json({ message: "Invalid authenticated user." });
    }

    if (actorId !== targetId) {
      return res.status(403).json({ message: "You can only update your own profile." });
    }

    try {
      const existingUser = await prisma.user.findUnique({
        where: { id: targetId },
        include: { profile: true },
      });

      if (!existingUser) {
        return res.status(404).json({ message: "User not found." });
      }

      const userData = {};
      let nextUsername = null;

      if (typeof req.body.username === "string") {
        const trimmed = req.body.username.trim();
        if (!trimmed) {
          return res.status(400).json({ message: "Username cannot be empty." });
        }
        userData.username = trimmed;
        nextUsername = trimmed;
      }

      if (typeof req.body.bio === "string") {
        userData.bio = req.body.bio.trim();
      }

      if (req.file?.buffer) {
        userData.profile_picture_url = await saveCleanAvatar(req.file.buffer);
      }

      const parsedPrivate =
        req.body.is_private !== undefined
          ? parseBoolean(req.body.is_private)
          : req.body.isPrivate !== undefined
            ? parseBoolean(req.body.isPrivate)
            : null;

      if (
        (req.body.is_private !== undefined || req.body.isPrivate !== undefined) &&
        parsedPrivate === null
      ) {
        return res.status(400).json({ message: "is_private must be a boolean." });
      }

      const updated = await prisma.$transaction(async (tx) => {
        const updatedUser =
          Object.keys(userData).length > 0
            ? await tx.user.update({
                where: { id: targetId },
                data: userData,
              })
            : existingUser;

        const updatedProfile =
          parsedPrivate !== null
            ? await tx.profile.upsert({
                where: { user_id: targetId },
                update: { is_private: parsedPrivate },
                create: {
                  user_id: targetId,
                  is_private: parsedPrivate,
                },
              })
            : existingUser.profile;

        return { user: updatedUser, profile: updatedProfile };
      });

      if (nextUsername && nextUsername !== existingUser.username) {
        addUsernameToBloom(nextUsername);
      }

      cache.delByPrefix(`profile:${targetId}:`);
      cache.delByPrefix(`user:${targetId}:`);
      cache.delByPrefix("users:list:");
      cache.delByPrefix("users:suggestions:");

      return res.status(200).json(updated);
    } catch (error) {
      if (error?.code === "P2002") {
        return res.status(409).json({ message: "Username is already taken." });
      }
      if (error?.message?.includes("Only JPEG, PNG")) {
        return res.status(400).json({ message: error.message });
      }
      console.error("[PATCH /:id error]:", error);
      return res.status(500).json({ message: "Unable to update user profile." });
    }
  }
);


export default router;

