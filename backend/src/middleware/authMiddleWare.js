import jwt from "jsonwebtoken";
import prisma from "../config/db.sql.js";

export default async function authMiddleWare(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token)
    return res.status(401).json({ message: "Please sign in to continue." });
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET_KEY, {
      algorithms: ["HS256"],
    });
  } catch {
    return res
      .status(401)
      .json({ message: "Your session has expired. Please sign in again." });
  }
  if (!Number.isSafeInteger(decoded.id) || decoded.id <= 0) {
    return res.status(401).json({ message: "Invalid authenticated user." });
  }
  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      include: { profile: true },
    });
    if (user?.profile?.account_status !== "active") {
      return res
        .status(401)
        .json({ message: "Please sign in with an active account." });
    }
    req.user = user;
    next();
  } catch {
    res
      .status(500)
      .json({ message: "Unable to verify your session. Please try again." });
  }
}

export function optionalAuth(req, res, next) {
  return req.headers.authorization ? authMiddleWare(req, res, next) : next();
}
