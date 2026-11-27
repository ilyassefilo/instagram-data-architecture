import mongoose from "../config/db.nosql.js";

const commentsSchema = new mongoose.Schema({
  post_id: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true }, // links to POSTS._id
  author_id: { type: String, required: true }, // links to USERS.user_id (sql)
  text: { type: String, required: true, trim: true, maxlength: 2200 },
}, {
  versionKey: false,
  timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
});

commentsSchema.index({ post_id: 1, created_at: -1, _id: -1 });

const Comment = mongoose.model("Comment", commentsSchema);

export default Comment;
