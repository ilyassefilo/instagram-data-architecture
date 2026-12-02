import mongoose from "../config/db.nosql.js";

const followSchema = new mongoose.Schema({
  follower_id: { type: String, required: true }, // user who follows
  following_id: { type: String, required: true }, // user being followed
  status: { type: String, required: true, enum: ["pending", "accepted"] },
  created_at: { type: Date, required: true, default: Date.now },
  accepted_at: { type: Date, required: false } // empty while pending
}, { versionKey: false });

// no double follow
followSchema.index({ follower_id: 1, following_id: 1 }, { unique: true });
followSchema.index({ following_id: 1, status: 1, created_at: -1, _id: -1 });
followSchema.index({ follower_id: 1, status: 1, created_at: -1, _id: -1 });

const Follow = mongoose.model("Follow", followSchema);

export default Follow;
