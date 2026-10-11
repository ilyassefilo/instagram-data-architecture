import mongoose from "../config/db.nosql.js";

// embedded inside the post media, it has no collection of its own
const mediaItemSchema = new mongoose.Schema({
  url: { type: String, required: true },
  kind: { type: String, required: true, enum: ["image", "video"] },
  thumbnail_url: { type: String, required: false },
  width: { type: Number, required: false },
  height: { type: Number, required: false },
  duration_seconds: { type: Number, required: false } // videos only
}, { _id: false, versionKey: false });

export default mediaItemSchema;
