import mongoose from "../config/db.nosql.js";
import mediaItemSchema from "./mediaItem.js";

const postsSchema = new mongoose.Schema({
  author_id: { type: String, required: true },
  type: { type: String, required: true }, // e.g., 'image', 'carousel', 'reel' maybe I will consider switching to enum
  caption: { type: String, required: false },
  media: { type: [mediaItemSchema] , required: false }, // the previous "string" was a mistake, changed it,
  created_at: { type: Date, required: true , default: Date.now },
  updated_at: { type: Date, required: false , default: Date.now }
}, { versionKey: false });

const Post = mongoose.model("Post", postsSchema);

export default Post;