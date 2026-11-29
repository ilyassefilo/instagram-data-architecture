import express from "express";
import bcrypt from "bcryptjs";
import prisma from "../config/db.sql.js";

export const usernamePattern = /^[a-zA-Z0-9._]{3,30}$/;
const phonePattern = /^\+?[0-9\s-]{7,15}$/;
const normalizePhone = (value) => value.replace(/[\s-]/g, "");
const router = express.Router();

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
