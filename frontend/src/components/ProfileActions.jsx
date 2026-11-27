import { useState } from "react";
import { Link } from "react-router-dom";
import Button from "./Button";
import { apiRequest } from "../utils/api";

export default function ProfileActions({ profile, viewerId, onFollowChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function toggleFollow() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/users/${profile.id}/follow`, {
        method: profile.follow_status === "none" ? "POST" : "DELETE",
      });
      await onFollowChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (profile.is_own_profile)
    return (
      <div className="flex flex-wrap gap-2">
        <Link
          className="rounded-lg bg-bg-tertiary px-5 py-2 text-sm font-semibold"
          to="/settings"
        >
          Edit profile
        </Link>
        <button
          className="rounded-lg bg-bg-tertiary px-5 py-2 text-sm font-semibold"
          onClick={() => setNotice("Story archives are coming soon.")}
        >
          View archive
        </button>
        {notice && (
          <p role="status" className="w-full text-sm text-text-secondary">
            {notice}
          </p>
        )}
      </div>
    );
  if (!viewerId)
    return (
      <Link
        className="rounded-lg bg-button-primary px-5 py-2 text-sm font-semibold"
        to={`/login?returnTo=${encodeURIComponent(`/profile/${profile.id}`)}`}
      >
        Log in to follow
      </Link>
    );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={toggleFollow} disabled={busy}>
          {busy
            ? "Updating…"
            : profile.follow_status === "accepted"
              ? "Following"
              : profile.follow_status === "pending"
                ? "Requested"
                : "Follow"}
        </Button>
        <Button onClick={() => setNotice("Messaging is coming soon.")}>
          Message
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-text-secondary">
          {notice}
        </p>
      )}
    </div>
  );
}
