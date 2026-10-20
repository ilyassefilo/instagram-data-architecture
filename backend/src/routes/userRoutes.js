import express from "express";
import prisma from "../config/db.sql.js";
import bcrypt from "bcryptjs";
import generateToken from "../utils/generateToken.js"
import Follow from "../models/follow.js"
import authMiddleWare from "../middleware/authMiddleWare.js"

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
      include: { login_credentials: true }
    })
    if (!user || !user.login_credentials){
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


// RETREIVE SEPEFIC USER   -> DONE
router.get("/:id", async (req, res) => {
  const { id } = req.params;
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
