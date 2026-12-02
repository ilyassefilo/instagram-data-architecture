import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { decodeToken, getToken } from "../utils/tokenOp";
import Comments from "../components/Comments";

function buildPostEndpoint(urlInput) {
  if (!urlInput) return "";
  const trimmed = String(urlInput).trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  const cleanBase = BACKEND_URL.replace(/\/+$/, "");
  if (trimmed.startsWith("/")) {
    return `${cleanBase}${trimmed}`;
  }

  return `${cleanBase}/reels/${encodeURIComponent(trimmed)}`;
}

function resolveMediaSrc(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:")) {
    return url;
  }
  const cleanBase = BACKEND_URL.replace(/\/+$/, "");
  return `${cleanBase}${url.startsWith("/") ? "" : "/"}${url}`;
}

function getLikesBaseUrl() {
  const cleanBase = BACKEND_URL.replace(/\/+$/, "");
  // Adjust to `${cleanBase}/api/likes` if your routes are mounted under /api
  return `${cleanBase}/likes`;
}

export default function RenderPost({ url }) {
  const { postId: routePostId } = useParams();
  const effectiveUrl = url ?? routePostId;
  const token = getToken();
  const decoded = decodeToken();
  const currentUserId = String(decoded?.id ?? decoded?._id ?? "");

  const [post, setPost] = useState(null);
  const [authorProfile, setAuthorProfile] = useState(null);
  const [activeSlide, setActiveSlide] = useState(0);

  const [isLiked, setIsLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [likeLoading, setLikeLoading] = useState(false);
  const [showComments, setShowComments] = useState(true);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    const loadPostAuthorAndLikes = async () => {
      const endpoint = buildPostEndpoint(effectiveUrl);

      if (!endpoint) {
        if (isMounted && !controller.signal.aborted) {
          setError("No post URL provided.");
          setLoading(false);
        }
        return;
      }

      if (isMounted && !controller.signal.aborted) {
        setLoading(true);
        setError("");
        setPost(null);
        setAuthorProfile(null);
        setActiveSlide(0);
        setIsLiked(false);
        setLikesCount(0);
      }

      const authHeaders = token
        ? {
            Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
          }
        : {};

      try {
        const postRes = await fetch(endpoint, {
          signal: controller.signal,
          headers: authHeaders,
        });

        if (!isMounted || controller.signal.aborted) return;

        const postData = await postRes.json().catch(() => ({}));
        if (!isMounted || controller.signal.aborted) return;

        if (!postRes.ok) {
          throw new Error(
            postData.error || postData.message || `Failed to fetch post (${postRes.status})`
          );
        }

        const resolvedPost = postData.post ?? postData;
        setPost(resolvedPost);
        setLikesCount(Number(resolvedPost?.likes_count ?? 0));

        const postId = resolvedPost?._id ?? resolvedPost?.id;
        const authorId = resolvedPost?.author_id;
        const cleanBase = BACKEND_URL.replace(/\/+$/, "");

        const tasks = [];

        if (authorId !== undefined && authorId !== null && String(authorId).trim() !== "") {
          tasks.push(
            fetch(`${cleanBase}/users/${encodeURIComponent(String(authorId))}`, {
              signal: controller.signal,
              headers: authHeaders,
            })
              .then(async (res) => (res.ok ? res.json().catch(() => ({})) : null))
              .then((profilePayload) => {
                if (!profilePayload || !isMounted || controller.signal.aborted) return;
                const outer = profilePayload.user || {};
                const identity = outer.user || outer;
                setAuthorProfile({
                  id: identity.id ?? outer.user_id ?? authorId,
                  username: identity.username || `user_${authorId}`,
                  bio: identity.bio || "",
                  profile_picture_url: resolveMediaSrc(identity.profile_picture_url || ""),
                });
              })
              .catch(() => {})
          );
        }

        if (postId) {
          tasks.push(
            fetch(`${getLikesBaseUrl()}/${encodeURIComponent(String(postId))}`, {
              signal: controller.signal,
              headers: authHeaders,
            })
              .then(async (res) => (res.ok ? res.json().catch(() => ({})) : null))
              .then((likesPayload) => {
                if (!likesPayload || !isMounted || controller.signal.aborted) return;

                const likesList = Array.isArray(likesPayload.likes) ? likesPayload.likes : [];
                const total =
                  typeof likesPayload.count === "number"
                    ? likesPayload.count
                    : likesList.length;

                const likedFromServer =
                  typeof likesPayload.likedByMe === "boolean"
                    ? likesPayload.likedByMe
                    : Boolean(
                        currentUserId &&
                          likesList.some((entry) => String(entry.user_id) === currentUserId)
                      );

                setLikesCount(total);
                setIsLiked(likedFromServer);
              })
              .catch(() => {})
          );
        }

        if (tasks.length > 0) {
          await Promise.all(tasks);
        }
      } catch (err) {
        if (err?.name === "AbortError" || controller.signal.aborted || !isMounted) {
          return;
        }
        setError(err.message);
      } finally {
        if (isMounted && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadPostAuthorAndLikes();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [effectiveUrl, token, currentUserId]);

  const handleToggleLike = async () => {
    const postId = post?._id ?? post?.id;
    if (!postId || likeLoading) return;

    if (!token || !currentUserId) {
      setError("Sign in to like posts.");
      return;
    }

    const prevLiked = isLiked;
    const prevCount = likesCount;
    const nextLiked = !prevLiked;

    // Optimistic UI update
    setIsLiked(nextLiked);
    setLikesCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));
    setLikeLoading(true);

    const authHeaders = {
      Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
    };

    try {
      const endpoint = `${getLikesBaseUrl()}/${encodeURIComponent(String(postId))}`;
      const res = await fetch(endpoint, {
        method: nextLiked ? "POST" : "DELETE",
        headers: authHeaders,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        // If already liked on POST (409), sync state to liked
        if (nextLiked && res.status === 409) {
          setIsLiked(true);
          if (typeof data.count === "number") setLikesCount(data.count);
          return;
        }
        throw new Error(data.error || `Like action failed (${res.status})`);
      }

      if (typeof data.count === "number") {
        setLikesCount(data.count);
      }
    } catch (err) {
      // Revert optimistic update on failure
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
      setError(err.message);
    } finally {
      setLikeLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-black text-text-primary flex items-center justify-center">
        <span className="text-sm opacity-60 tracking-widest uppercase">
          Loading post...
        </span>
      </div>
    );
  }

  if (error && !post) {
    return (
      <div className="w-full min-h-screen bg-black text-text-primary flex items-center justify-center p-6">
        <div className="w-full max-w-xl rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-300">
          {error}
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="w-full min-h-screen bg-black text-text-primary flex items-center justify-center">
        <span className="text-sm opacity-60">Post not found.</span>
      </div>
    );
  }

  const mediaList = Array.isArray(post.media) ? post.media : [];
  const safeSlide = Math.min(activeSlide, Math.max(mediaList.length - 1, 0));
  const currentMedia = mediaList[safeSlide];
  const currentMediaUrl = resolveMediaSrc(
    typeof currentMedia === "string" ? currentMedia : currentMedia?.url || ""
  );
  const isCurrentVideo =
    post.type === "reel" ||
    currentMedia?.type === "video" ||
    /\.(mp4|mov|webm|mkv)(\?.*)?$/i.test(currentMediaUrl);

  const authorName = authorProfile?.username || `User #${post.author_id}`;
  const authorAvatar = authorProfile?.profile_picture_url || "";
  const resolvedPostId = post._id ?? post.id;

  return (
    <section className="w-full max-w-3xl min-h-screen bg-black mx-auto text-text-primary flex flex-col md:pl-16">
      <header className="w-full flex items-center justify-between px-4 sm:px-8 py-4 border-b border-border bg-black">
        <Link to={`/profile/${post.author_id}`} className="flex items-center gap-3.5 min-w-0 hover:opacity-85 transition">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            {authorAvatar ? (
              <img
                src={authorAvatar}
                alt={authorName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm font-semibold uppercase">
                {authorName.slice(0, 1)}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{authorName}</p>
            {authorProfile?.bio && (
              <p className="text-xs text-text-secondary truncate">{authorProfile.bio}</p>
            )}
          </div>
        </Link>

        <span className="text-xs uppercase tracking-wider text-text-secondary shrink-0">
          {post.type || "post"}
        </span>
      </header>

      {mediaList.length > 0 && (
        <div className="relative w-full flex-1 min-h-[65vh] bg-black flex items-center justify-center overflow-hidden">
          {currentMediaUrl &&
            (isCurrentVideo ? (
              <video
                key={currentMediaUrl}
                src={currentMediaUrl}
                controls
                playsInline
                className="w-full h-full max-h-[82vh] object-contain"
              />
            ) : (
              <img
                key={currentMediaUrl}
                src={currentMediaUrl}
                alt={post.caption || `Post slide ${safeSlide + 1}`}
                className="w-full h-full max-h-[82vh] object-contain"
              />
            ))}

          {mediaList.length > 1 && (
            <>
              <span className="absolute top-4 right-4 rounded-full bg-black/75 border border-white/15 px-3 py-1 text-xs font-medium">
                {safeSlide + 1} / {mediaList.length}
              </span>

              <button
                type="button"
                onClick={() =>
                  setActiveSlide((prev) => (prev === 0 ? mediaList.length - 1 : prev - 1))
                }
                aria-label="Previous slide"
                className="absolute left-4 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 border border-white/15 flex items-center justify-center text-sm hover:bg-black transition cursor-pointer"
              >
                &lt;
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveSlide((prev) => (prev === mediaList.length - 1 ? 0 : prev + 1))
                }
                aria-label="Next slide"
                className="absolute right-4 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 border border-white/15 flex items-center justify-center text-sm hover:bg-black transition cursor-pointer"
              >
                &gt;
              </button>

              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
                {mediaList.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Go to slide ${idx + 1}`}
                    onClick={() => setActiveSlide(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === safeSlide ? "w-5 bg-white" : "w-1.5 bg-white/40"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Action Bar, Caption & Timestamp Footer */}
      <footer className="w-full px-4 sm:px-8 py-4 border-t border-border bg-black space-y-2.5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleToggleLike}
            disabled={likeLoading}
            aria-pressed={isLiked}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium border transition cursor-pointer disabled:opacity-60 ${
              isLiked
                ? "bg-red-500/20 border-red-500/50 text-red-300"
                : "bg-white/5 border-white/15 text-text-primary hover:bg-white/10"
            }`}
          >
            {isLiked ? "Liked" : "Like"}
          </button>

          <span className="text-sm font-semibold">
            {likesCount} {likesCount === 1 ? "like" : "likes"}
          </span>

          {resolvedPostId && (
            <button
              type="button"
              onClick={() => setShowComments((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-lg text-sm font-medium border bg-white/5 border-white/15 text-text-primary hover:bg-white/10 transition cursor-pointer"
            >
              {showComments ? "Hide Comments" : "Comments"}
            </button>
          )}
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}

        {post.caption && (
          <p className="text-sm leading-relaxed">
            <span className="font-semibold mr-2">{authorName}</span>
            <span>{post.caption}</span>
          </p>
        )}

        {post.created_at && (
          <p className="text-xs text-text-secondary">
            {new Date(post.created_at).toLocaleString()}
          </p>
        )}
      </footer>

      {showComments && resolvedPostId && (
        <div className="w-full px-4 sm:px-8 py-6 border-t border-border bg-bg-primary">
          <Comments key={resolvedPostId} postId={String(resolvedPostId)} />
        </div>
      )}
    </section>
  );
}