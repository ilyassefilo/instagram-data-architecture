import jwt from "jsonwebtoken"
function generateToken(user) {
  return jwt.sign(
    user ,
    process.env.JWT_SECRET_KEY,
    { expiresIn: "1h" },
  );
}


export default generateToken;