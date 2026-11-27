import Follow from "../models/follow.js";
import Post from "../models/posts.js";

export const publicUser = {
  id: true,
  username: true,
  bio: true,
  profile_picture_url: true,
};

export async function profileAccess(user, viewerId) {
  const own = user.id === viewerId;
  const follow =
    viewerId && !own
      ? await Follow.findOne({
          follower_id: String(viewerId),
          following_id: String(user.id),
        }).lean()
      : null;
  return {
    is_own_profile: own,
    follow_status: follow?.status ?? "none",
    can_view_posts:
      own || !user.profile.is_private || follow?.status === "accepted",
  };
}

export async function presentProfile(user, viewerId) {
  const id = String(user.id);
  const [access, posts, followers, following] = await Promise.all([
    profileAccess(user, viewerId),
    Post.countDocuments({ author_id: id, is_deleted: false }),
    Follow.countDocuments({ following_id: id, status: "accepted" }),
    Follow.countDocuments({ follower_id: id, status: "accepted" }),
  ]);
  return {
    id: user.id,
    username: user.username,
    bio: user.bio,
    profile_picture_url: user.profile_picture_url,
    is_private: user.profile.is_private,
    posts_count: posts,
    followers_count: followers,
    following_count: following,
    ...access,
  };
}
