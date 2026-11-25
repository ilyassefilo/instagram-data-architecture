import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FiGrid, FiBookmark, FiUser, FiLock, FiPlus } from "react-icons/fi";
import { useAuth } from "../auth/AuthContext";
import { apiRequest } from "../utils/api";
import ProfileHeader from "./ProfileHeader";
import ProfileActions from "../components/ProfileActions";
import ProfilePeople from "../components/ProfilePeople";
import ProfilePosts from "../components/ProfilePosts";

export default function Profile() {
  const { userId: routeId } = useParams();
  const { user, loading } = useAuth();
  const userId = routeId || user?.id;
  if (loading)
    return (
      <p role="status" className="p-8">
        Loading your account…
      </p>
    );
  return (
    <ProfileContent key={`${userId}:${user?.id ?? "guest"}`} userId={userId} />
  );
}

function ProfileContent({ userId }) {
  const [profile, setProfile] = useState(null);
  const [viewerId, setViewerId] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [people, setPeople] = useState(null);
  const [tab, setTab] = useState("posts");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/users/${encodeURIComponent(userId)}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setProfile(data.user);
          setViewerId(data.viewer_id);
          setError("");
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [userId, attempt]);
  async function refresh() {
    const data = await apiRequest(`/users/${userId}`);
    setProfile(data.user);
    setViewerId(data.viewer_id);
  }
  if (error)
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-12">
        <p role="alert" className="text-red-400">
          {error}
        </p>
        <button
          onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}
          className="text-button-primary"
        >
          Try again
        </button>
        <Link to="/profile" className="ml-4">
          My profile
        </Link>
      </main>
    );
  if (!profile)
    return (
      <p role="status" className="py-16 text-center text-text-secondary">
        Loading profile…
      </p>
    );
  const tabs = [
    ["posts", FiGrid, "Posts"],
    ...(profile.is_own_profile ? [["saved", FiBookmark, "Saved"]] : []),
    ["tagged", FiUser, "Tagged"],
  ];
  return (
    <main className="mx-auto max-w-[975px] px-4 py-8 sm:px-8 sm:py-12">
      <ProfileHeader user={profile} onConnections={setPeople}>
        <ProfileActions
          profile={profile}
          viewerId={viewerId}
          onFollowChange={refresh}
        />
      </ProfileHeader>
      {profile.is_own_profile && (
        <div className="mt-6">
          <button
            className="text-sm text-button-primary"
            onClick={() => setPeople("requests")}
          >
            View follow requests
          </button>
        </div>
      )}
      {profile.is_own_profile && (
        <div className="py-9 sm:px-5">
          <button
            className="flex flex-col items-center gap-2 text-sm"
            onClick={() => setNotice("Story highlights are coming soon.")}
          >
            <span className="flex h-20 w-20 items-center justify-center rounded-full border border-border bg-bg-secondary">
              <FiPlus size={36} strokeWidth={1} />
            </span>
            New highlight
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="mb-4 text-sm text-text-secondary">
          {notice}
        </p>
      )}
      <div
        role="tablist"
        aria-label="Profile content"
        className="mt-8 flex justify-center gap-10 border-t border-border sm:gap-16"
      >
        {tabs.map(([id, Icon, label]) => (
          <button
            key={id}
            id={`tab-${id}`}
            role="tab"
            aria-selected={tab === id}
            aria-controls="profile-panel"
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 border-t py-5 text-xs font-semibold uppercase tracking-widest ${tab === id ? "border-text-primary text-text-primary" : "border-transparent text-text-secondary"}`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>
      <div id="profile-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab !== "posts" ? (
          <div className="flex flex-col items-center gap-4 py-16">
            <FiBookmark size={40} />
            <h2 className="text-2xl font-semibold">
              {tab === "saved" ? "Saved posts" : "Tagged posts"}
            </h2>
            <p className="text-text-secondary">
              Coming soon. This feature is not available yet.
            </p>
          </div>
        ) : !profile.can_view_posts ? (
          <div className="flex flex-col items-center gap-4 border-t border-border py-16">
            <FiLock size={44} />
            <h2 className="text-xl font-semibold">This account is private</h2>
            <p className="text-center text-sm text-text-secondary">
              Follow this account to see their photos and videos.
            </p>
          </div>
        ) : (
          <ProfilePosts
            key={`${profile.id}:${profile.follow_status}`}
            userId={profile.id}
            own={profile.is_own_profile}
          />
        )}
      </div>
      {people && (
        <ProfilePeople
          key={people}
          userId={profile.id}
          kind={people}
          onClose={() => setPeople(null)}
          onChange={refresh}
        />
      )}
      <footer className="mt-12 text-center text-xs text-text-secondary">
        Instagram · Student project
      </footer>
    </main>
  );
}
