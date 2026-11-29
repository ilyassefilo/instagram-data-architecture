import { useEffect, useState } from "react";
import { BACKEND_URL } from "../constants/constants";
import { getToken } from "../utils/tokenOp";
import ProfileHeader from "./ProfileHeader";
import ProfileActions from "../components/ProfileActions";

export default function Profile({ userId, loggedInUserId, onEditProfile, onConnections, children }) {
  // Reset the profile state when the viewed user or viewer changes
  return (
    <ProfileContent
      key={`${userId}:${loggedInUserId ?? "guest"}`}
      userId={userId}
      loggedInUserId={loggedInUserId}
      onEditProfile={onEditProfile}
      onConnections={onConnections}
      children={children}
    />
  );
}

function ProfileContent({ userId, loggedInUserId, onEditProfile, onConnections, children }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchProfile() {
      try {
        if (userId === undefined || userId === null || userId === "") {
          throw new Error("No user was selected.");
        }

        const token = getToken();
        const baseUrl = BACKEND_URL.replace(/\/$/, "");

        const response = await fetch(
          `${baseUrl}/users/${encodeURIComponent(userId)}`,
          {
            signal: controller.signal,
            // current backend middleware expects the raw token
            headers: token ? { Authorization: token } : {},
          }
        );

        const data = await response.json();

        if (!response.ok) {
          const message =
            typeof data === "string"
              ? data
              : data.message || data.error;

          throw new Error(message || "Could not load this profile.");
        }

        if (!data.user) {
          throw new Error("User not found.");
        }

        if (!controller.signal.aborted) {
          setProfile(data.user);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || "Something went wrong.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchProfile();

    return () => controller.abort();
  }, [userId, revision]);

  function handleFollowChange(nextStatus) {
    setProfile((currentProfile) => {
      if (
        !currentProfile ||
        currentProfile.follow_status === nextStatus
      ) {
        return currentProfile;
      }

      const change =
        Number(nextStatus === "accepted") -
        Number(currentProfile.follow_status === "accepted");

      return {
        ...currentProfile,
        follow_status: nextStatus,
        can_view_posts:
          currentProfile.is_own_profile || !currentProfile.is_private ||
          nextStatus === "accepted",
        followers_count:
          typeof currentProfile.followers_count === "number"
            ? Math.max(0, currentProfile.followers_count + change)
            : currentProfile.followers_count,
      };
    });
  }

  if (loading) {
    return (
      <p role="status" className="p-8 text-center text-text-secondary">
        Loading profile...
      </p>
    );
  }

  if (error) {
    return (
      <p role="alert" className="p-8 text-center text-red-500">
        {error}
      </p>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <ProfileHeader user={profile} onConnections={onConnections}>
        <ProfileActions
          profileUserId={userId}
          loggedInUserId={loggedInUserId}
          initialFollowStatus={profile.follow_status}
          onFollowChange={handleFollowChange}
          onEditProfile={onEditProfile}
        />
      </ProfileHeader>
      {children?.(profile, refresh)}
    </main>
  );
}
