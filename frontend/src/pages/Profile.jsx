import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { getToken } from "../utils/tokenOp";

export default function Profile({ userId: propUserId }) {
  const { userId: paramUserId, id: paramId } = useParams();
  const navigate = useNavigate();

  // Support prop-based userId, /:userId, or /:id route params
  const targetUserId = propUserId ?? paramUserId ?? paramId;

  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [isSelf, setIsSelf] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    // 1. Reset state when targetUserId changes
    setProfile(null);
    setPosts([]);
    setError(null);
    setLoading(true);

    const fetchProfileData = async () => {
      try {
        const token = getToken();
        let currentUserId = null;

        if (token) {
          try {
            const payload = JSON.parse(atob(token.split(".")[1]));
            currentUserId = payload.id;
          } catch (e) {
            console.error("Invalid token format", e);
          }
        }

        const resolvedId = targetUserId || currentUserId;
        if (!resolvedId) {
          if (isMounted) {
            setError("User not found.");
            setLoading(false);
          }
          return;
        }

        const viewingSelf =
          currentUserId !== null && Number(currentUserId) === Number(resolvedId);
        if (isMounted) setIsSelf(viewingSelf);

        // 2. Fetch profile metadata
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`${BACKEND_URL}/users/profile/${resolvedId}`, {
          headers,
        });

        if (!res.ok) {
          throw new Error(`Failed to fetch profile (${res.status})`);
        }

        const data = await res.json();
        if (!isMounted) return;

        setProfile(data.user);
        if (typeof data.user.is_following === "boolean") {
          setIsFollowing(data.user.is_following);
        }

        // 3. Fetch first 6 posts if self OR public profile (or if already following)
        const canViewPosts =
          viewingSelf ||  data.user.is_following;

        if (canViewPosts) {
          const postsRes = await fetch(
            `${BACKEND_URL}/posts/user/${resolvedId}?limit=6&offset=0`,
            { headers }
          );
          if (postsRes.ok && isMounted) {
            const postsData = await postsRes.json();
            setPosts(postsData.posts || postsData || []);
          }
        }
      } catch (err) {
        if (isMounted) setError(err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchProfileData();

    return () => {
      isMounted = false;
    };
  }, [targetUserId]);

  const handleFollowToggle = async () => {
    const token = getToken();
    if (!token) {
      navigate("/login");
      return;
    }

    const previousState = isFollowing;
    setIsFollowing(!previousState);
    setProfile((prev) => ({
      ...prev,
      followers_count: prev.followers_count + (previousState ? -1 : 1),
    }));

    try {
      const res = await fetch(
        `${BACKEND_URL}/users/${profile.user_id}/follow`,
        {
          method: previousState ? "DELETE" : "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!res.ok) throw new Error("Follow action failed");
    } catch (err) {
      setIsFollowing(previousState);
      setProfile((prev) => ({
        ...prev,
        followers_count: prev.followers_count + (previousState ? 1 : -1),
      }));
      console.error(err);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-bg-primary text-text-primary flex items-center justify-center">
        <span className="text-sm opacity-60 tracking-widest uppercase">
          Loading profile...
        </span>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="w-full min-h-screen bg-bg-primary text-text-primary flex items-center justify-center">
        <p className="text-red-400">{error || "Profile unavailable."}</p>
      </div>
    );
  }

  const {
    posts_count,
    followers_count,
    following_count,
    user: identity,
  } = profile;

  const canViewContent = isSelf || isFollowing;

  return (
    <div className="w-full min-h-screen bg-bg-primary text-text-primary px-4 py-8">
      <div className="max-w-4xl mx-auto">
        {/* Top Header Section */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-8 pb-8 border-b border-white/10">
          {/* Avatar */}
          <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full overflow-hidden bg-white/5 border border-white/15 flex-shrink-0 flex items-center justify-center">
            {identity?.profile_picture_url ? (
              <img
                src={`${BACKEND_URL}${identity.profile_picture_url}`}
                alt={identity.username}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-3xl font-semibold uppercase opacity-50">
                {identity?.username?.[0] || "?"}
              </span>
            )}
          </div>

          {/* Info & Actions */}
          <div className="flex-1 flex flex-col items-center sm:items-start text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 mb-4">
              <h1 className="text-2xl font-semibold tracking-tight">
                {identity?.username}
              </h1>

              {isSelf ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate("/settings")}
                    className="px-4 py-1.5 text-sm font-medium rounded-lg bg-white/10 hover:bg-white/15 transition cursor-pointer"
                  >
                    Edit Profile
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleFollowToggle}
                  className={`px-6 py-1.5 text-sm font-medium rounded-lg transition cursor-pointer ${
                    isFollowing
                      ? "bg-white/10 text-text-primary hover:bg-white/15"
                      : "bg-white text-black hover:bg-white/90"
                  }`}
                >
                  {isFollowing ? "Following" : "Follow"}
                </button>
              )}
            </div>

            {/* Stats Row */}
            <div className="flex items-center gap-8 mb-4 text-sm">
              <div>
                <span className="font-semibold text-base">{posts_count}</span>{" "}
                <span className="opacity-60">posts</span>
              </div>
              <div>
                <span className="font-semibold text-base">{followers_count}</span>{" "}
                <span className="opacity-60">followers</span>
              </div>
              <div>
                <span className="font-semibold text-base">{following_count}</span>{" "}
                <span className="opacity-60">following</span>
              </div>
            </div>

            {/* Bio */}
            {identity?.bio ? (
              <p className="text-sm opacity-85 whitespace-pre-line max-w-lg">
                {identity.bio}
              </p>
            ) : (
              isSelf && (
                <p className="text-sm opacity-40 italic">
                  No bio yet. Click Edit Profile to add one.
                </p>
              )
            )}
          </div>
        </div>

        {/* Posts Grid Section */}
        <div className="pt-8">
          {!canViewContent ? (
            <div className="py-16 text-center border border-white/10 rounded-xl bg-white/[0.02]">
              <p className="font-medium mb-1">This Account is Private</p>
              <p className="text-sm opacity-60">
                Follow this account to see their photos and videos.
              </p>
            </div>
          ) : posts.length === 0 ? (
            <div className="py-16 text-center opacity-50 text-sm">
              No posts yet.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 sm:gap-4">
              {posts.slice(0, 6).map((post) => (
                <div
                  key={post.id}
                  onClick={() => navigate(`/post/${post.id}`)}
                  className="aspect-square bg-white/5 overflow-hidden rounded-sm sm:rounded-lg cursor-pointer group relative"
                >
                  <img
                    src={post.media_url || post.image_url}
                    alt={post.caption || "User post"}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}