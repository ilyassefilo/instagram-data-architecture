import jwt from "jsonwebtoken";

function authMiddleWare(req, res, next) {
  const rawHeader = req.headers["authorization"];
  if (!rawHeader) {
    return res.status(401).json({ message: "Not Token Provided" });
  }

  const token = rawHeader.startsWith("Bearer ")
    ? rawHeader.slice(7).trim()
    : rawHeader.trim();

  if (!token) {
    return res.status(401).json({ message: "Not Token Provided" });
  }

  jwt.verify(token, process.env.JWT_SECRET_KEY, (err, decoded) => {
    if (err) {
      return res.status(401).json({ message: "Invalid token" });
    }
    req.user = decoded;
    next();
  });
}

export default authMiddleWare;