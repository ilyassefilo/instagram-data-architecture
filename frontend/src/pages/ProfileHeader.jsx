import { useState } from "react";

export default function ProfileHeader({ user, children, onConnections }) {
  const [imageFailed, setImageFailed] = useState(false);

  const displayName = user.full_name || user.username || "User";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="flex flex-col gap-6 sm:flex-row sm:gap-12">
      {/* Profile picture */}
      <div className="shrink-0">
        {user.profile_picture_url && !imageFailed ? (
          <img
            src={user.profile_picture_url}
            alt={`${displayName}'s profile`}
            onError={() => setImageFailed(true)}
            className="h-28 w-28 rounded-full object-cover sm:h-36 sm:w-36"
          />
        ) : (
          <div
            role="img"
            aria-label={`${displayName}'s profile`}
            className="flex h-28 w-28 items-center justify-center rounded-full bg-bg-tertiary text-4xl sm:h-36 sm:w-36"
          >
            {initial}
          </div>
        )}
      </div>

      {/* User information */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="wrap-break-words text-2xl">
            {user.username || "Username unavailable"}
          </h1>

          {/* ProfileActions will appear here */}
          {children}
        </div>

        <ul className="my-6 flex flex-wrap gap-6">
          <li>
            <strong>{user.posts_count ?? "—"}</strong> posts
          </li>

          <li>
            <button disabled={!onConnections || user.can_view_posts === false} onClick={() => onConnections?.("followers")}>
            <strong>{user.followers_count ?? "—"}</strong> followers
            </button>
          </li>

          <li>
            <button disabled={!onConnections || user.can_view_posts === false} onClick={() => onConnections?.("following")}>
            <strong>{user.following_count ?? "—"}</strong> following
            </button>
          </li>
        </ul>

        {user.full_name && (
          <p className="font-semibold">{user.full_name}</p>
        )}

        {user.bio && (
          <p className="mt-1 whitespace-pre-wrap wrap-break-words">
            {user.bio}
          </p>
        )}
      </div>
    </header>
  );
}
