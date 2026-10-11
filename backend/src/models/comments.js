import mongoose from "../config/db.nosql.js";

const commentsSchema = new mongoose.Schema({
  post_id: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true }, // links to POSTS._id
  author_id: { type: String, required: true }, // links to USERS.user_id (sql)
  text: { type: String, required: true },
  created_at: { type: Date, required: true, default: Date.now },
  updated_at: { type: Date, required: false, default: Date.now }
}, { versionKey: false });

const Comment = mongoose.model("Comment", commentsSchema);

export default Comment;
