import { useState } from "react";
import { Link } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { getToken } from "../utils/tokenOp";

const USERS_LIMIT = 10;
const POSTS_LIMIT = 12;

function resolveMediaSrc(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:")) {
    return url;
  }
  const cleanBase = BACKEND_URL.replace(/\/+$/, "");
  return `${cleanBase}${url.startsWith("/") ? "" : "/"}${url}`;
}

export default function Search() {
  const token = getToken();
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [filterMode, setFilterMode] = useState("all"); // "all" | "users" | "posts"

  const [users, setUsers] = useState([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersCursor, setUsersCursor] = useState(null);

  const [posts, setPosts] = useState([]);
  const [postsTotal, setPostsTotal] = useState(0);
  const [postsCursor, setPostsCursor] = useState(null);

  const [loading, setLoading] = useState(false);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [error, setError] = useState("");

  const authHeaders = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : {};

  const fetchUsers = async (searchText, cursor = null) => {
    const cleanBase = BACKEND_URL.replace(/\/+$/, "");
    const params = new URLSearchParams({
      limit: String(USERS_LIMIT),
      search: searchText,
    });
    if (cursor) params.set("cursor", cursor);

    const res = await fetch(`${cleanBase}/users?${params.toString()}`, {
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || data.error || `Users search failed (${res.status})`);
    }
    return data;
  };

  const fetchPosts = async (searchText, cursor = null) => {
    const cleanBase = BACKEND_URL.replace(/\/+$/, "");
    const params = new URLSearchParams({
      limit: String(POSTS_LIMIT),
      search: searchText,
      type: "all",
    });
    if (cursor) params.set("cursor", cursor);

    const res = await fetch(`${cleanBase}/reels?${params.toString()}`, {
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || `Posts search failed (${res.status})`);
    }
    return data;
  };

  const handleSearch = async (event) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!token) {
      setError("Please sign in to search.");
      return;
    }

    setSubmittedQuery(trimmed);
    setLoading(true);
    setError("");

    try {
      const [usersData, postsData] = await Promise.all([
        fetchUsers(trimmed, null),
        fetchPosts(trimmed, null),
      ]);

      setUsers(Array.isArray(usersData.users) ? usersData.users : []);
      setUsersTotal(Number(usersData.total ?? 0));
      setUsersCursor(usersData.next_cursor ?? null);

      setPosts(Array.isArray(postsData.posts) ? postsData.posts : []);
      setPostsTotal(Number(postsData.total ?? 0));
      setPostsCursor(postsData.next_cursor ?? null);
    } catch (err) {
      setError(err.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMoreUsers = async () => {
    if (!usersCursor || loadingMoreUsers) return;
    setLoadingMoreUsers(true);
    setError("");
    try {
      const data = await fetchUsers(submittedQuery, usersCursor);
      const incoming = Array.isArray(data.users) ? data.users : [];
      setUsers((prev) => {
        const seen = new Set(prev.map((u) => u.id));
        return [...prev, ...incoming.filter((u) => !seen.has(u.id))];
      });
      setUsersCursor(data.next_cursor ?? null);
    } catch (err) {
      setError(err.message || "Could not load more users.");
    } finally {
      setLoadingMoreUsers(false);
    }
  };

  const handleLoadMorePosts = async () => {
    if (!postsCursor || loadingMorePosts) return;
    setLoadingMorePosts(true);
    setError("");
    try {
      const data = await fetchPosts(submittedQuery, postsCursor);
      const incoming = Array.isArray(data.posts) ? data.posts : [];
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => String(p._id)));
        return [...prev, ...incoming.filter((p) => !seen.has(String(p._id)))];
      });
      setPostsCursor(data.next_cursor ?? null);
    } catch (err) {
      setError(err.message || "Could not load more posts.");
    } finally {
      setLoadingMorePosts(false);
    }
  };

  const showUsers = filterMode === "all" || filterMode === "users";
  const showPosts = filterMode === "all" || filterMode === "posts";

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 pb-24 md:pl-24">
      <h1 className="text-2xl font-semibold tracking-tight mb-4">Search</h1>

      <form onSubmit={handleSearch} className="flex gap-2 mb-6">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search users by username or posts by caption..."
          className="flex-1 rounded-xl border border-border bg-bg-secondary px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-button-primary"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-button-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-button-hover disabled:opacity-50 transition cursor-pointer"
        >
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {[
          { key: "all", label: "All Results" },
          { key: "users", label: `Users (${usersTotal})` },
          { key: "posts", label: `Posts (${postsTotal})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterMode(tab.key)}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium border transition cursor-pointer ${
              filterMode === tab.key
                ? "bg-button-primary border-button-primary text-white"
                : "bg-white/5 border-white/15 text-text-secondary hover:text-text-primary"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {!loading && submittedQuery === "" && users.length === 0 && posts.length === 0 && (
        <p className="text-sm text-text-secondary">
          Enter a keyword and press Search to see up to 10 matching users and 12 posts by caption.
        </p>
      )}

      {showUsers && (users.length > 0 || submittedQuery !== "") && (
        <section className="mb-10">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Users</h2>
            {filterMode === "all" && usersTotal > users.length && (
              <button
                type="button"
                onClick={() => setFilterMode("users")}
                className="text-xs text-button-primary hover:underline cursor-pointer"
              >
                Show only users
              </button>
            )}
          </div>

          {users.length === 0 ? (
            <p className="text-sm text-text-secondary">No matching users found.</p>
          ) : (
            <ul className="divide-y divide-border rounded-2xl border border-border bg-bg-secondary">
              {users.map((u) => {
                const avatar = resolveMediaSrc(u.profile_picture_url || "");
                return (
                  <li key={u.id}>
                    <Link
                      to={`/profile/${u.id}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition"
                    >
                      {avatar ? (
                        <img
                          src={avatar}
                          alt={u.username || `user_${u.id}`}
                          className="h-10 w-10 rounded-full object-cover border border-white/15 shrink-0"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold uppercase">
                          {(u.username || "?").slice(0, 1)}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {u.username || `user_${u.id}`}
                        </p>
                        {u.bio && (
                          <p className="truncate text-xs text-text-secondary">{u.bio}</p>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {usersCursor && (
            <div className="mt-4">
              <button
                type="button"
                onClick={handleLoadMoreUsers}
                disabled={loadingMoreUsers}
                className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50 transition cursor-pointer"
              >
                {loadingMoreUsers ? "Loading..." : "Load more users"}
              </button>
            </div>
          )}
        </section>
      )}

      {showPosts && (posts.length > 0 || submittedQuery !== "") && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Posts</h2>
            {filterMode === "all" && postsTotal > posts.length && (
              <button
                type="button"
                onClick={() => setFilterMode("posts")}
                className="text-xs text-button-primary hover:underline cursor-pointer"
              >
                Show only posts
              </button>
            )}
          </div>

          {posts.length === 0 ? (
            <p className="text-sm text-text-secondary">No matching posts found.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {posts.map((post) => {
                const firstMedia = Array.isArray(post.media) ? post.media[0] : null;
                const mediaUrl = resolveMediaSrc(
                  typeof firstMedia === "string" ? firstMedia : firstMedia?.url || ""
                );
                const isVideo =
                  post.type === "reel" ||
                  firstMedia?.type === "video" ||
                  /\.(mp4|mov|webm|mkv)(\?.*)?$/i.test(mediaUrl);

                return (
                  <Link
                    key={post._id}
                    to={`/posts/${encodeURIComponent(String(post._id))}`}
                    className="group overflow-hidden rounded-xl border border-border bg-bg-secondary flex flex-col"
                  >
                    <div className="aspect-square bg-black flex items-center justify-center overflow-hidden">
                      {mediaUrl ? (
                        isVideo ? (
                          <video
                            src={mediaUrl}
                            muted
                            playsInline
                            className="h-full w-full object-cover group-hover:scale-105 transition"
                          />
                        ) : (
                          <img
                            src={mediaUrl}
                            alt={post.caption || "Post"}
                            className="h-full w-full object-cover group-hover:scale-105 transition"
                          />
                        )
                      ) : (
                        <span className="text-xs text-text-secondary">No media</span>
                      )}
                    </div>
                    <div className="p-3 space-y-1">
                      <p className="text-xs font-semibold truncate">
                        {post.author?.username || `User #${post.author_id}`}
                      </p>
                      <p className="text-xs text-text-secondary line-clamp-2">
                        {post.caption || "No caption"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {postsCursor && (
            <div className="mt-4">
              <button
                type="button"
                onClick={handleLoadMorePosts}
                disabled={loadingMorePosts}
                className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50 transition cursor-pointer"
              >
                {loadingMorePosts ? "Loading..." : "Load more posts"}
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
