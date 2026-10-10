import express from "express";
import cors from "cors";
import prisma from "./config/db.sql.js";
import bcrypt from "bcryptjs";
import generateToken from "./utils/generateToken.js";
// Import the nesseray routes
// import authRoutes from "./routes/authRoutes.js"
// Initial Middlewaters (Interceptors)
const app = express();
app.use(cors());
app.use(express.json());
const PORT = process.env.PORT || 5000;

app.get("/", (req, res) => {
  res.send("Hello, Express!");
});
app.get("/users", async (req, res) => {
  try {
    const users = await prisma.user.findMany();
    
    res.json({ result: users });
  } catch (error) {
    res.status(501).json(error.message);
  }
});
app.get("/users/:id",async (req, res) => {
  const { id } = req.params;
  console.log(id);
  const user = await prisma.user.findUnique({
    where : {
      id : id 
    }
  });
  try {
    
    res.json({ user });
  } catch (error) {
    res.status(501).json(error.message);
  }
});
app.post("/register", async (req, res) => {
  const { username, email, password, phone_number } = req.body;
  
  try {
    const passwordHashed = bcrypt.hashSync(password, 10);

    // Prisma nested write: Creates the user, profile, and login credentials together
    const newUser = await prisma.user.create({
      data: {
        username,
        profile: {
          create: {
            // Optional: specify custom defaults if you want, otherwise schema defaults take over
            account_status: "active",
            is_private: false,
            user_role: "user"
          }
        },
        login_credentials: {
          create: {
            email,
            password: passwordHashed,
            phone_number
          }
        }
      },
      include: {
        profile: true,
        login_credentials: true
      }
    });

    /* 
    const token = generateToken({ username, phone_number });
    return res.status(201).json({ token });
    */

    res.status(201).json({ message: "User registered successfully", userId: newUser.id });
  } catch (error) {
    // Handle duplicate entries (like unique constraint failure on email or username)
    /* if (error.code === 'P2002') {
      return res.status(400).json({ error: "Username or email already exists." });
    } */
    res.status(503).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
