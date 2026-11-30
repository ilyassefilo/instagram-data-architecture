import express from "express";
import bcrypt from "bcryptjs";
import generateToken from "../../utils/generateToken.js"
// import User Model to deal with it 

const router = express.Router();

router.post("/login", async (req, res) => {
  const { username , password } = req.body;
  try {
    // find the user first with his name (SEARCH SQL DATABASE)
    const user ;
    
    if (!user) {
      return res.status(401).json({ message: "User Not Found!" });
    }
    // check password
    const isMatch = bcrypt.compareSync(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid Credentials!" });
    }
    // generate token
    const token = generateToken(user);
    delete userObj.password;
    // return the user without his password decrypted to the frontend
    res.status(200).json({ user, token });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});
// register
router.post("/register" , async (req , res) => {

})

export default router;