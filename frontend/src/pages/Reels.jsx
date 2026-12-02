import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { getToken } from "../utils/tokenOp";
import Comments from "../components/Comments";

const REELS_PAGE_SIZE = 10;
const LIKES_PAGE_SIZE = 15;

function resolveMediaSrc(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:")) {
    return url;
  }
  const cleanBase = BACKEND_URL.replace(/\/+$/, "");
  return `${cleanBase}${url.startsWith("/") ? "" : "/"}${url}`;
}

export default function Reels() {
  const token = getToken();
  const [reels, setReels] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [openCommentsId, setOpenCommentsId] = useState(null);

  // Per-reel like state: { [reelId]: { count, likedByMe, busy } }
  const [likeMeta, setLikeMeta] = useState({});

  // Likes inspection modal state
  const [likesModalPostId, setLikesModalPostId] = useState(null);
  const [likesItems, setLikesItems] = useState([]);
  const [likesCursor, setLikesCursor] = useState(null);
  const [likesLoading, setLikesLoading] = useState(false);
  const [likesError, setLikesError] = useState("");

  const sentinelRef = useRef(null);
  const fetchingRef = useRef(false);

  const authHeader = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : {};

  const hydrateLikeMeta = useCallback(
    async (items) => {
      if (!token || items.length === 0) return;
      const cleanBase = BACKEND_URL.replace(/\/+$/, "");
      const results = await Promise.all(
        items.map(async (item) => {
          const id = String(item._id);
          try {
            const res = await fetch(`${cleanBase}/likes/${encodeURIComponent(id)}?limit=1`, {
              headers: {
                Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
              },
            });
            if (!res.ok) return null;
            const data = await res.json().catch(() => null);
            if (!data) return null;
            return [
              id,
              {
                count: Number(data.count ?? 0),
                likedByMe: Boolean(data.likedByMe),
                busy: false,
              },
            ];
          } catch {
            return null;
          }
        })
      );

      setLikeMeta((prev) => {
        const next = { ...prev };
        for (const entry of results) {
          if (entry) next[entry[0]] = entry[1];
        }
        return next;
      });
    },
    [token]
  );

  const fetchReels = useCallback(
    async (cursor = null) => {
      if (!token || fetchingRef.current) return;
      fetchingRef.current = true;
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      setError("");

      try {
        const cleanBase = BACKEND_URL.replace(/\/+$/, "");
        const params = new URLSearchParams({
          type: "reel",
          limit: String(REELS_PAGE_SIZE),
        });
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`${cleanBase}/reels?${params.toString()}`, {
          headers: {
            Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
          },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || data.message || `Failed to load reels (${res.status})`);
        }

        const incoming = Array.isArray(data.posts) ? data.posts : [];
        setReels((prev) => {
          if (!cursor) return incoming;
          const seen = new Set(prev.map((item) => String(item._id)));
          return [...prev, ...incoming.filter((item) => !seen.has(String(item._id)))];
        });
        setNextCursor(data.next_cursor ?? null);
        hydrateLikeMeta(incoming);
      } catch (err) {
        setError(err.message || "Unable to load reels.");
      } finally {
        fetchingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [token, hydrateLikeMeta]
  );

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    fetchReels(null);
  }, [token, fetchReels]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !nextCursor || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && nextCursor && !fetchingRef.current) {
          fetchReels(nextCursor);
        }
      },
      { rootMargin: "400px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [nextCursor, loading, loadingMore, fetchReels]);

  const handleToggleLike = async (reelId) => {
    if (!token) return;
    const current = likeMeta[reelId] || { count: 0, likedByMe: false, busy: false };
    if (current.busy) return;

    const nextLiked = !current.likedByMe;
    const nextCount = Math.max(0, current.count + (nextLiked ? 1 : -1));

    setLikeMeta((prev) => ({
      ...prev,
      [reelId]: { count: nextCount, likedByMe: nextLiked, busy: true },
    }));

    try {
      const cleanBase = BACKEND_URL.replace(/\/+$/, "");
      const res = await fetch(`${cleanBase}/likes/${encodeURIComponent(reelId)}`, {
        method: nextLiked ? "POST" : "DELETE",
        headers: authHeader,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && !(nextLiked && res.status === 409)) {
        throw new Error(data.error || "Like action failed.");
      }

      setLikeMeta((prev) => ({
        ...prev,
        [reelId]: {
          count: typeof data.count === "number" ? data.count : nextCount,
          likedByMe: nextLiked,
          busy: false,
        },
      }));
    } catch (err) {
      setLikeMeta((prev) => ({
        ...prev,
        [reelId]: { ...current, busy: false },
      }));
      setError(err.message || "Could not update like.");
    }
  };

  const fetchLikesPage = async (postId, cursor = null) => {
    if (!token || likesLoading) return;
    setLikesLoading(true);
    setLikesError("");

    try {
      const cleanBase = BACKEND_URL.replace(/\/+$/, "");
      const params = new URLSearchParams({ limit: String(LIKES_PAGE_SIZE) });
      if (cursor) params.set("cursor", cursor);

      const res = await fetch(
        `${cleanBase}/likes/${encodeURIComponent(postId)}?${params.toString()}`,
        { headers: authHeader }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || `Failed to load likes (${res.status})`);
      }

      const incoming = Array.isArray(data.likes) ? data.likes : [];
      setLikesItems((prev) => {
        if (!cursor) return incoming;
        const seen = new Set(prev.map((item) => String(item._id)));
        return [...prev, ...incoming.filter((item) => !seen.has(String(item._id)))];
      });
      setLikesCursor(data.next_cursor ?? null);
    } catch (err) {
      setLikesError(err.message || "Unable to load likes.");
    } finally {
      setLikesLoading(false);
    }
  };

  const openLikesModal = (postId) => {
    setLikesModalPostId(postId);
    setLikesItems([]);
    setLikesCursor(null);
    setLikesError("");
    fetchLikesPage(postId, null);
  };

  if (!token) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold mb-3">Reels</h1>
        <p className="text-sm text-text-secondary mb-6">Sign in to watch reels.</p>
        <Link
          to="/login"
          className="inline-block rounded-lg bg-button-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-button-hover transition"
        >
          Sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-8 pb-24 md:pl-24">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Reels</h1>
        <Link
          to="/post"
          className="rounded-lg bg-button-primary px-3.5 py-1.5 text-xs font-medium text-white hover:bg-button-hover transition"
        >
          Upload Reel
        </Link>
      </header>

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-text-secondary">Loading reels...</p>
      ) : reels.length === 0 ? (
        <div className="rounded-2xl border border-border bg-bg-secondary p-8 text-center">
          <p className="text-sm text-text-secondary">No reels available yet.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {reels.map((reel) => {
            const reelId = String(reel._id);
            const firstMedia = Array.isArray(reel.media) ? reel.media[0] : null;
            const mediaUrl = resolveMediaSrc(
              typeof firstMedia === "string" ? firstMedia : firstMedia?.url || ""
            );
            const authorName = reel.author?.username || `User #${reel.author_id}`;
            const avatarUrl = resolveMediaSrc(reel.author?.profile_picture_url || "");
            const isCommentsOpen = openCommentsId === reelId;
            const meta = likeMeta[reelId] || { count: 0, likedByMe: false, busy: false };

            return (
              <article
                key={reelId}
                className="overflow-hidden rounded-2xl border border-border bg-bg-secondary"
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <Link
                    to={`/profile/${reel.author_id}`}
                    className="flex items-center gap-3 min-w-0 hover:opacity-85 transition"
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={authorName}
                        className="h-9 w-9 rounded-full object-cover border border-white/15 shrink-0"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold uppercase">
                        {authorName.slice(0, 1)}
                      </span>
                    )}
                    <span className="truncate text-sm font-semibold">{authorName}</span>
                  </Link>
                  <Link
                    to={`/posts/${encodeURIComponent(reelId)}`}
                    className="text-xs text-text-secondary hover:text-text-primary transition"
                  >
                    Open post
                  </Link>
                </div>

                {mediaUrl && (
                  <div className="bg-black flex items-center justify-center">
                    <video
                      src={mediaUrl}
                      controls
                      playsInline
                      loop
                      className="w-full max-h-[60vh] object-contain"
                    />
                  </div>
                )}

                <div className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={meta.busy}
                      onClick={() => handleToggleLike(reelId)}
                      aria-pressed={meta.likedByMe}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-60 ${
                        meta.likedByMe
                          ? "bg-red-500/20 border-red-500/50 text-red-300"
                          : "bg-white/5 border-white/15 text-text-primary hover:bg-white/10"
                      }`}
                    >
                      {meta.likedByMe ? "Liked" : "Like"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openLikesModal(reelId)}
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10 transition cursor-pointer"
                    >
                      View Likes ({meta.count})
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsId((prev) => (prev === reelId ? null : reelId))
                      }
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10 transition cursor-pointer"
                    >
                      {isCommentsOpen ? "Hide Comments" : "Comments"}
                    </button>
                  </div>

                  {reel.caption && (
                    <p className="text-sm leading-relaxed">
                      <Link to={`/profile/${reel.author_id}`} className="font-semibold mr-2">
                        {authorName}
                      </Link>
                      <span>{reel.caption}</span>
                    </p>
                  )}

                  {reel.created_at && (
                    <p className="text-xs text-text-secondary">
                      {new Date(reel.created_at).toLocaleString()}
                    </p>
                  )}

                  {isCommentsOpen && (
                    <div className="pt-3 border-t border-border">
                      <Comments key={reelId} postId={reelId} />
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div ref={sentinelRef} className="py-6 text-center">
        {loadingMore && (
          <p className="text-sm text-text-secondary">Loading more reels...</p>
        )}
        {!loadingMore && nextCursor && (
          <button
            type="button"
            onClick={() => fetchReels(nextCursor)}
            className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 transition cursor-pointer"
          >
            Load more reels
          </button>
        )}
        {!loading && !loadingMore && reels.length > 0 && !nextCursor && (
          <p className="text-xs text-text-secondary">You have reached the end of reels.</p>
        )}
      </div>

      {likesModalPostId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Likes"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-bg-secondary overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <h2 className="text-base font-semibold">Liked by</h2>
              <button
                type="button"
                onClick={() => setLikesModalPostId(null)}
                aria-label="Close"
                className="rounded-lg px-2 py-1 text-sm text-text-secondary hover:text-text-primary cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-4 space-y-3">
              {likesError && <p className="text-sm text-red-400">{likesError}</p>}

              {!likesLoading && !likesError && likesItems.length === 0 && (
                <p className="text-sm text-text-secondary text-center py-6">
                  No likes yet.
                </p>
              )}

              <ul className="space-y-2">
                {likesItems.map((entry) => {
                  const user = entry.user;
                  const displayName = user?.username || `User #${entry.user_id}`;
                  const avatar = resolveMediaSrc(user?.profile_picture_url || "");
                  const profileId = user?.id ?? entry.user_id;

                  return (
                    <li key={entry._id}>
                      <Link
                        to={`/profile/${profileId}`}
                        onClick={() => setLikesModalPostId(null)}
                        className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/5 transition"
                      >
                        {avatar ? (
                          <img
                            src={avatar}
                            alt={displayName}
                            className="h-10 w-10 rounded-full object-cover border border-white/15 shrink-0"
                          />
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold uppercase">
                            {displayName.slice(0, 1)}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{displayName}</p>
                          {user?.bio && (
                            <p className="truncate text-xs text-text-secondary">{user.bio}</p>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {likesLoading && (
                <p className="text-center text-xs text-text-secondary py-2">Loading...</p>
              )}

              {!likesLoading && likesCursor && (
                <button
                  type="button"
                  onClick={() => fetchLikesPage(likesModalPostId, likesCursor)}
                  className="w-full rounded-lg border border-white/15 bg-white/5 py-2 text-sm hover:bg-white/10 transition cursor-pointer"
                >
                  Load more
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
