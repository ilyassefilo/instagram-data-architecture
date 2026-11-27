import express from "express";
import bcrypt from "bcryptjs";
import prisma from "../config/db.sql.js";
import generateToken from "../utils/generateToken.js";

export const usernamePattern = /^[a-zA-Z0-9._]{3,30}$/;
const phonePattern = /^\+?[0-9\s-]{7,15}$/;
const normalizePhone = (value) => value.replace(/[\s-]/g, "");
const router = express.Router();

router.post("/login", async (req, res) => {
  const { username, password } = req.body ?? {};
  if (
    typeof username !== "string" ||
    !username.trim() ||
    username.length > 254 ||
    typeof password !== "string" ||
    !password ||
    Buffer.byteLength(password) > 72
  ) {
    return res
      .status(400)
      .json({
        message: "Enter your username, email or phone number and password.",
      });
  }
  const identifier = username.trim();
  try {
    const users = await prisma.user.findMany({
      where: {
        OR: [
          { username: identifier },
          { login_credentials: { email: identifier.toLowerCase() } },
          ...(phonePattern.test(identifier)
            ? [
                {
                  login_credentials: {
                    phone_number: normalizePhone(identifier),
                  },
                },
              ]
            : []),
        ],
      },
      include: { login_credentials: true, profile: true },
      take: 2,
    });
    // Ambiguous phone numbers must never sign in to an arbitrary account.
    const user = users.length === 1 ? users[0] : null;
    if (
      !user?.login_credentials ||
      user.profile?.account_status !== "active" ||
      !(await bcrypt.compare(password, user.login_credentials.password))
    ) {
      return res
        .status(401)
        .json({ message: "Invalid credentials or inactive account." });
    }
    res.json({
      token: generateToken({ id: user.id, username: user.username }),
    });
  } catch {
    res.status(500).json({ message: "Unable to log in. Please try again." });
  }
});

export async function register(req, res) {
  const { username, email, password, phone_number } = req.body ?? {};
  if (typeof username !== "string" || !usernamePattern.test(username.trim())) {
    return res
      .status(400)
      .json({
        message:
          "Username must be 3–30 letters, numbers, underscores or periods.",
      });
  }
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72 ||
    !/[a-zA-Z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    return res
      .status(400)
      .json({
        message:
          "Password must contain a letter and a number, with at least 8 characters and at most 72 bytes.",
      });
  }
  if (
    phone_number !== undefined &&
    (typeof phone_number !== "string" ||
      (phone_number.trim() && !phonePattern.test(phone_number.trim())))
  ) {
    return res.status(400).json({ message: "Enter a valid phone number." });
  }
  try {
    const user = await prisma.user.create({
      data: {
        username: username.trim(),
        profile: { create: {} },
        login_credentials: {
          create: {
            email: email.trim().toLowerCase(),
            password: await bcrypt.hash(password, 10),
            phone_number: phone_number?.trim()
              ? normalizePhone(phone_number.trim())
              : null,
          },
        },
      },
    });
    res
      .status(201)
      .json({ message: "User registered successfully", userId: user.id });
  } catch (error) {
    res.status(error.code === "P2002" ? 409 : 500).json({
      message:
        error.code === "P2002"
          ? "Username or email already exists."
          : "Unable to register. Please try again.",
    });
  }
}

router.post("/register", register);
export default router;
