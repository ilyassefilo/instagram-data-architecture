import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { getToken } from "../utils/tokenOp";

const PAGE_SIZE = 10;

function resolveMediaSrc(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:")) {
    return url;
  }
  const cleanBase = BACKEND_URL.replace(/\/+$/, "");
  return `${cleanBase}${url.startsWith("/") ? "" : "/"}${url}`;
}

export default function Home() {
  const token = getToken();
  const [posts, setPosts] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const sentinelRef = useRef(null);
  const fetchingRef = useRef(false);

  const fetchBatch = useCallback(
    async (cursor = null) => {
      if (!token || fetchingRef.current) return;
      fetchingRef.current = true;
      if (cursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const cleanBase = BACKEND_URL.replace(/\/+$/, "");
        const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`${cleanBase}/reels?${params.toString()}`, {
          headers: {
            Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
          },
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || data.message || `Failed to load feed (${res.status})`);
        }

        const incoming = Array.isArray(data.posts) ? data.posts : [];
        setPosts((prev) => {
          if (!cursor) return incoming;
          const seen = new Set(prev.map((p) => String(p._id)));
          return [...prev, ...incoming.filter((p) => !seen.has(String(p._id)))];
        });
        setNextCursor(data.next_cursor ?? null);
      } catch (err) {
        setError(err.message || "Unable to load feed.");
        if (err.message === "Invalid token") {
          window.location.href = "/login";
        }
      } finally {
        fetchingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [token]
  );

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    fetchBatch(null);
  }, [token, fetchBatch]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !nextCursor || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && nextCursor && !fetchingRef.current) {
          fetchBatch(nextCursor);
        }
      },
      { rootMargin: "300px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [nextCursor, loading, loadingMore, fetchBatch]);

  if (!token) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold mb-3">Welcome to Instagram</h1>
        <p className="text-sm text-text-secondary mb-6">
          Sign in to browse the home feed.
        </p>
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
        <h1 className="text-xl font-semibold tracking-tight">Home Feed</h1>
        <Link
          to="/search"
          className="text-sm text-text-secondary hover:text-text-primary transition"
        >
          Search
        </Link>
      </header>

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-text-secondary">Loading feed...</p>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-border bg-bg-secondary p-8 text-center">
          <p className="text-sm text-text-secondary">No posts available yet.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {posts.map((post) => {
            const firstMedia = Array.isArray(post.media) ? post.media[0] : null;
            const mediaUrl = resolveMediaSrc(
              typeof firstMedia === "string" ? firstMedia : firstMedia?.url || ""
            );
            const isVideo =
              post.type === "reel" ||
              firstMedia?.type === "video" ||
              /\.(mp4|mov|webm|mkv)(\?.*)?$/i.test(mediaUrl);
            const authorName = post.author?.username || `User #${post.author_id}`;
            const avatarUrl = resolveMediaSrc(post.author?.profile_picture_url || "");

            return (
              <article
                key={post._id}
                className="overflow-hidden rounded-2xl border border-border bg-bg-secondary"
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <Link
                    to={`/profile/${post.author_id}`}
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
                  <span className="text-xs uppercase tracking-wider text-text-secondary">
                    {post.type || "post"}
                  </span>
                </div>

                {mediaUrl && (
                  <div className="bg-black flex items-center justify-center max-h-[540px] overflow-hidden">
                    {isVideo ? (
                      <video
                        src={mediaUrl}
                        controls
                        playsInline
                        className="w-full max-h-[540px] object-contain"
                      />
                    ) : (
                      <img
                        src={mediaUrl}
                        alt={post.caption || "Post media"}
                        className="w-full max-h-[540px] object-cover"
                      />
                    )}
                  </div>
                )}

                <div className="p-4 space-y-2">
                  <div className="flex items-center gap-4">
                    <Link
                      to={`/posts/${encodeURIComponent(String(post._id))}`}
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10 transition"
                    >
                      Open &amp; Comment
                    </Link>
                    {Array.isArray(post.media) && post.media.length > 1 && (
                      <span className="text-xs text-text-secondary">
                        +{post.media.length - 1} more media
                      </span>
                    )}
                  </div>

                  {post.caption && (
                    <p className="text-sm leading-relaxed">
                      <Link to={`/profile/${post.author_id}`} className="font-semibold mr-2">
                        {authorName}
                      </Link>
                      <span>{post.caption}</span>
                    </p>
                  )}

                  {post.created_at && (
                    <p className="text-xs text-text-secondary">
                      {new Date(post.created_at).toLocaleString()}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div ref={sentinelRef} className="py-6 text-center">
        {loadingMore && (
          <p className="text-sm text-text-secondary">Loading next 10 posts...</p>
        )}
        {!loadingMore && nextCursor && (
          <button
            type="button"
            onClick={() => fetchBatch(nextCursor)}
            className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 transition cursor-pointer"
          >
            Load more
          </button>
        )}
        {!loading && !loadingMore && posts.length > 0 && !nextCursor && (
          <p className="text-xs text-text-secondary">You have reached the end of the feed.</p>
        )}
      </div>
    </main>
  );
}
