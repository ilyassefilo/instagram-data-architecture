function generateToken(user) {
  jwt.sign(
    { user },
    process.env.JWT_SECRET_KEY,
    { expiresIn: "1h" },
  );
}


export default generateToken;