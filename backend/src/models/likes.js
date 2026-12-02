import mongoose from "../config/db.nosql.js";

const likesSchema = new mongoose.Schema({
  post_id: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true }, // links to POSTS._id
  user_id: { type: String, required: true }, // links to USERS.user_id (sql)
  created_at: { type: Date, required: true, default: Date.now }
}, { versionKey: false });

// a user can like a post only once
likesSchema.index({ post_id: 1, user_id: 1 }, { unique: true });
likesSchema.index({ post_id: 1, created_at: -1, _id: -1 });

const Like = mongoose.model("Like", likesSchema);

export default Like;
