import mongoose from "../config/db.nosql.js";

const postsSchema = new mongoose.Schema({
  author_id: { type: String, required: true },
  type: { type: String, required: true }, // e.g., 'image', 'carousel', 'reel' maybe I will consider switching to enum
  caption: { type: String, required: false },
  media: { type: [String], required: false }, 
  created_at: { type: Date, required: true , default: Date.now },
  updated_at: { type: Date, required: false , default: Date.now },
  like_count : { type: Number, required: true, default: 0 },
  comment_count : { type: Number, required: true, default: 0 },
  is_deleted : {type: Boolean, required: true, default: false}
}, { versionKey: false });

const Post = mongoose.model("Post", postsSchema);

export default Post;
/* 
caption: { type: String, required: false },
*/