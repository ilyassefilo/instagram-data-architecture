import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { getToken } from "../utils/tokenOp";

const PAGE_SIZE = 20;

function resolveAvatarUrl(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:")) {
    return url;
  }
  const cleanBase = BACKEND_URL.replace(/\/+$/, "");
  return `${cleanBase}${url.startsWith("/") ? "" : "/"}${url}`;
}

export default function Discover() {
  const token = getToken();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState(null);
  const [followingIds, setFollowingIds] = useState(() => new Set());
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const fetchSuggestions = useCallback(
    async (cursor = null) => {
      if (!token) return;
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      setError("");

      try {
        const cleanBase = BACKEND_URL.replace(/\/+$/, "");
        const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`${cleanBase}/users/suggestions?${params.toString()}`, {
          headers: {
            Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
          },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.message || `Failed to load suggestions (${res.status})`);
        }

        const incoming = Array.isArray(data.users) ? data.users : [];
        setUsers((prev) => {
          if (!cursor) return incoming;
          const seen = new Set(prev.map((u) => u.id));
          return [...prev, ...incoming.filter((u) => !seen.has(u.id))];
        });
        setTotal(Number(data.total ?? 0));
        setNextCursor(data.next_cursor ?? null);
      } catch (err) {
        setError(err.message || "Unable to load people to follow.");
      } finally {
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
    fetchSuggestions(null);
  }, [token, fetchSuggestions]);

  const handleToggleFollow = async (targetUserId) => {
    if (!token || pendingIds.has(targetUserId)) return;

    const currentlyFollowing = followingIds.has(targetUserId);
    setPendingIds((prev) => new Set(prev).add(targetUserId));
    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (currentlyFollowing) next.delete(targetUserId);
      else next.add(targetUserId);
      return next;
    });
    setError("");

    try {
      const cleanBase = BACKEND_URL.replace(/\/+$/, "");
      const res = await fetch(`${cleanBase}/users/${targetUserId}/follow`, {
        method: currentlyFollowing ? "DELETE" : "POST",
        headers: {
          Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Follow action failed.");
      }
    } catch (err) {
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (currentlyFollowing) next.add(targetUserId);
        else next.delete(targetUserId);
        return next;
      });
      setError(err.message || "Could not update follow status.");
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(targetUserId);
        return next;
      });
    }
  };

  if (!token) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold mb-3">Discover People</h1>
        <p className="text-sm text-text-secondary mb-6">
          Sign in to discover accounts you are not following yet.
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
    <main className="mx-auto max-w-2xl px-4 py-8 pb-24 md:pl-24">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Discover People</h1>
          <p className="text-xs text-text-secondary mt-1">
            {total} {total === 1 ? "person" : "people"} you are not following yet
          </p>
        </div>
      </header>

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-text-secondary">
          Loading suggestions...
        </p>
      ) : users.length === 0 ? (
        <div className="rounded-2xl border border-border bg-bg-secondary p-8 text-center">
          <p className="text-sm text-text-secondary">
            You are already following everyone available.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-bg-secondary">
          {users.map((u) => {
            const avatar = resolveAvatarUrl(u.profile_picture_url || "");
            const isFollowed = followingIds.has(u.id);
            const isBusy = pendingIds.has(u.id);

            return (
              <li
                key={u.id}
                className="flex items-center justify-between gap-4 px-4 py-3.5"
              >
                <Link
                  to={`/profile/${u.id}`}
                  className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-85 transition"
                >
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={u.username || `user_${u.id}`}
                      className="h-11 w-11 rounded-full object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold uppercase">
                      {(u.username || "?").slice(0, 1)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {u.username || `user_${u.id}`}
                    </p>
                    {u.bio ? (
                      <p className="truncate text-xs text-text-secondary">{u.bio}</p>
                    ) : (
                      <p className="text-xs text-text-secondary">
                        {u.profile?.followers_count ?? 0} followers
                      </p>
                    )}
                  </div>
                </Link>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleToggleFollow(u.id)}
                  className={`shrink-0 rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                    isFollowed
                      ? "border border-white/15 bg-white/10 text-text-primary hover:bg-white/15"
                      : "bg-button-primary text-white hover:bg-button-hover"
                  }`}
                >
                  {isFollowed ? "Following" : "Follow"}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && nextCursor && (
        <div className="mt-6 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => fetchSuggestions(nextCursor)}
            className="rounded-lg border border-white/15 bg-white/5 px-5 py-2 text-sm hover:bg-white/10 disabled:opacity-50 transition cursor-pointer"
          >
            {loadingMore ? "Loading..." : "Load more people"}
          </button>
        </div>
      )}
    </main>
  );
}
