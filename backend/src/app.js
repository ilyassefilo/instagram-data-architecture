import express from "express";
import cors from "cors";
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

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
