import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiCamera, FiFilm, FiLayers } from "react-icons/fi";
import { apiRequest } from "../utils/api";

function PostTile({ post }) {
  const [failed, setFailed] = useState(false);
  const media = post.media?.[0];
  const video = post.type === "reel";
  const valid = typeof media === "string" && /^https?:\/\//i.test(media);
  return (
    <Link
      to={`/posts/${post._id}/comments`}
      aria-label={post.caption ? `Open post: ${post.caption}` : "Open post"}
      className="group relative flex aspect-square min-w-0 items-center justify-center overflow-hidden bg-bg-tertiary focus-visible:outline-2 focus-visible:outline-button-primary"
    >
      {valid && !failed ? (
        video ? (
          <video
            src={media}
            muted
            playsInline
            preload="metadata"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={media}
            alt={post.caption || "Profile post"}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        )
      ) : (
        <div className="p-3 text-center">
          <FiCamera className="mx-auto mb-2" size={28} />
          <span className="line-clamp-3 text-xs text-text-secondary sm:text-sm">
            {post.caption || "Media preview unavailable"}
          </span>
        </div>
      )}
      {video ? (
        <FiFilm
          aria-label="Reel"
          className="absolute right-2 top-2 drop-shadow"
          size={22}
        />
      ) : (
        post.media?.length > 1 && (
          <FiLayers
            aria-label="Multiple photos"
            className="absolute right-2 top-2 drop-shadow"
            size={22}
          />
        )
      )}
      <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm font-semibold opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        View comments
      </span>
    </Link>
  );
}

export default function ProfilePosts({ userId, own }) {
  const [page, setPage] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/users/${userId}/posts`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setPage(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setPage(null);
          setError(err.message);
        }
      });
    return () => controller.abort();
  }, [userId, attempt]);
  async function more() {
    setBusy(true);
    setError("");
    try {
      const next = await apiRequest(
        `/users/${userId}/posts?cursor=${page.next_cursor}`,
      );
      setPage((current) => ({
        ...next,
        posts: [
          ...current.posts,
          ...next.posts.filter(
            (post) => !current.posts.some((item) => item._id === post._id),
          ),
        ],
      }));
    } catch (err) {
      setError(err.message);
      if ([401, 403, 404].includes(err.status)) setPage(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Profile posts">
      {!page && !error && (
        <p role="status" className="py-12 text-center">
          Loading posts…
        </p>
      )}
      {error && (
        <div className="py-8 text-center">
          <p role="alert" className="text-red-400">
            {error}
          </p>
          <button
            onClick={() => setAttempt((value) => value + 1)}
            className="mt-3 text-button-primary"
          >
            Retry posts
          </button>
        </div>
      )}
      {page?.posts.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-16">
          <FiCamera
            size={56}
            className="rounded-full border border-text-primary p-3"
          />
          <h2 className="text-3xl font-semibold">
            {own ? "Share your first photo" : "No posts yet"}
          </h2>
          <p className="text-center text-sm text-text-secondary">
            {own
              ? "Your photos and videos will appear here. Creating posts from the app is coming soon."
              : "When they share photos and videos, they’ll appear here."}
          </p>
        </div>
      )}
      <div className="grid grid-cols-3 gap-1">
        {page?.posts.map((post) => (
          <PostTile key={post._id} post={post} />
        ))}
      </div>
      {page?.next_cursor && (
        <div className="py-6 text-center">
          <button
            onClick={more}
            disabled={busy}
            className="text-button-primary"
          >
            {busy ? "Loading…" : "Load more posts"}
          </button>
        </div>
      )}
    </section>
  );
}
