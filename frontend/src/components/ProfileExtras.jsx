import { useState } from "react";
import { Link } from "react-router-dom";
import { FiGrid, FiBookmark, FiUser, FiLock, FiPlus } from "react-icons/fi";
import ProfilePeople from "./ProfilePeople";
import ProfilePosts from "./ProfilePosts";

// Additional features compose with the original profile through its content slot.
export default function ProfileExtras({ profile, viewerId, people, setPeople, refresh }) {
  const [tab, setTab] = useState("posts");
  const [notice, setNotice] = useState("");
  const tabs = [
    ["posts", FiGrid, "Posts"],
    ...(profile.is_own_profile ? [["saved", FiBookmark, "Saved"]] : []),
    ["tagged", FiUser, "Tagged"],
  ];
  return (
    <>
      {!viewerId && (
        <Link className="mt-4 inline-block text-button-primary" to={`/login?returnTo=${encodeURIComponent(`/profile/${profile.id}`)}`}>
          Log in to follow
        </Link>
      )}
      {viewerId && (
        <div className="mt-4">
          <button className="text-sm text-text-secondary" onClick={() => setNotice(profile.is_own_profile ? "Story archives are coming soon." : "Messaging is coming soon.")}>
            {profile.is_own_profile ? "View archive" : "Message"}
          </button>
        </div>
      )}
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
    </>
  );
}
