import express from "express";
import {
  checkUsername,
  lockUsername,
  releaseUsernameLock,
} from "../utils/reserveUsername.js";
import prisma from "../config/db.sql.js";
const router = express.Router();

// Derive a stable holder key from authenticated user ID or a client session header
function getHolderKey(req) {
  if (req.user?.id) return `user:${req.user.id}`;
  const sessionHeader = req.headers["x-lock-session"];
  if (typeof sessionHeader === "string" && sessionHeader.length >= 8) {
    return `anon:${sessionHeader}`;
  }
  return `ip:${req.ip}`;
}

router.get("/check-username/:username", async (req, res) => {
  const { username } = req.params;
  if (!username || username.trim().length < 3) {
    return res.status(400).json({
      isAvailable: false,
      message: "Username must be at least 3 characters.",
    });
  }

  try {
    const holderKey = getHolderKey(req);
    const result = await checkUsername(prisma, username, holderKey);
    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({
      message: "Unable to check username availability.",
    });
  }
});

// Lock username for 2 minutes
router.post("/lock-username", async (req, res) => {
  const { username } = req.body;
  if (!username || username.trim().length < 3) {
    return res.status(400).json({ message: "Invalid username." });
  }

  try {
    const holderKey = getHolderKey(req);
    const result = await lockUsername(req.prisma, username, holderKey);
    if (!result.locked) {
      return res.status(409).json(result);
    }
    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({ message: "Unable to lock username." });
  }
});

// Optional: release lock early if user changes input or leaves
router.post("/release-username", (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ message: "Username required." });
  const holderKey = getHolderKey(req);
  releaseUsernameLock(username, holderKey);
  return res.status(200).json({ released: true });
});

export default router;