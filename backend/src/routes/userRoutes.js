import express from "express";
import prisma from "../config/db.sql.js";
import bcrypt from "bcryptjs";
const router = express.Router();

// RETREIVE SEPEFIC USER   -> DONE
router.get("/:id", async (req, res) => {
  const { id } = req.params;
  console.log(id);
  try {
  const user = await prisma.profile.findFirst({
    where: {
      user_id: Number(id),
    },
  });
  if (user == null)  {
    throw new Error("User Not Found!");
  }
    res.json({ user });
  } catch (error) {
    res.status(501).json(error.message);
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

    res
      .status(201)
      .json({ message: "User registered successfully", userId: newUser.id });
  } catch (error) {
    res.status(503).json({ error: error.message });
  }
});

// MODIFY THE DATA OF SPECIFC USER
router.patch("/:id", async (req, res) => {});

export default router;

// TODO : NO TOUCH IT HERE
/* 
app.get("/users", async (req, res) => {
  try {
    const users = await prisma.user.findMany();

    res.json({ result: users });
  } catch (error) {
    res.status(501).json(error.message);
  }
});
*/
