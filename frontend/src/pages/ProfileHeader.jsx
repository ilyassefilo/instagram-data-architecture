import { useState } from "react";

export default function ProfileHeader({ user, children, onConnections }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const name = user.username || "User";
  return (
    <header className="flex flex-col gap-6 sm:flex-row sm:gap-12 lg:gap-20">
      <div className="shrink-0 sm:px-5">
        {user.profile_picture_url && failedUrl !== user.profile_picture_url ? (
          <img
            src={user.profile_picture_url}
            alt={`${name}'s profile`}
            referrerPolicy="no-referrer"
            onError={() => setFailedUrl(user.profile_picture_url)}
            className="h-24 w-24 rounded-full object-cover sm:h-36 sm:w-36"
          />
        ) : (
          <div
            role="img"
            aria-label={`${name}'s profile`}
            className="flex h-24 w-24 items-center justify-center rounded-full border border-border bg-bg-tertiary text-4xl sm:h-36 sm:w-36"
          >
            {name[0].toUpperCase()}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="wrap-break-words text-xl">{name}</h1>
          {children}
        </div>
        <ul className="my-6 flex flex-wrap gap-6 text-sm sm:text-base">
          <li>
            <strong>{user.posts_count.toLocaleString()}</strong> posts
          </li>
          <li>
            <button
              disabled={!user.can_view_posts}
              onClick={() => onConnections("followers")}
            >
              <strong>{user.followers_count.toLocaleString()}</strong> followers
            </button>
          </li>
          <li>
            <button
              disabled={!user.can_view_posts}
              onClick={() => onConnections("following")}
            >
              <strong>{user.following_count.toLocaleString()}</strong> following
            </button>
          </li>
        </ul>
        {user.bio && (
          <p className="whitespace-pre-wrap wrap-break-words text-sm">
            {user.bio}
          </p>
        )}
        {user.is_private && (
          <p className="mt-2 text-xs text-text-secondary">Private account</p>
        )}
      </div>
    </header>
  );
}
