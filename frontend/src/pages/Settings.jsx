import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { apiRequest } from "../utils/api";

const inputClass =
  "mt-2 w-full rounded-xl border border-border bg-bg-secondary p-3 focus:outline-none focus:ring-2 focus:ring-button-primary";

export default function Settings() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/users/${user.id}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setProfile(data.user);
          setError("");
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [user.id, attempt]);
  if (error)
    return (
      <main className="space-y-4 p-8">
        <p role="alert">{error}</p>
        <button onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </button>
      </main>
    );
  return profile ? (
    <ProfileEditor profile={profile} />
  ) : (
    <p role="status" className="p-8">
      Loading profile…
    </p>
  );
}

function ProfileEditor({ profile }) {
  const { updateUser } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    username: profile.username || "",
    bio: profile.bio || "",
    profile_picture_url: profile.profile_picture_url || "",
    is_private: profile.is_private,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key, value) =>
    setValues((current) => ({ ...current, [key]: value }));
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { user } = await apiRequest(`/users/${profile.id}`, {
        method: "PATCH",
        body: JSON.stringify(values),
      });
      updateUser(user);
      navigate("/profile", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-8">
      <Link to="/profile" className="text-sm text-text-secondary">
        ← Back to profile
      </Link>
      <h1 className="mb-8 mt-6 text-2xl font-semibold">Edit profile</h1>
      <form onSubmit={save} className="space-y-7">
        <div className="rounded-2xl bg-bg-tertiary p-5">
          <p className="font-semibold">{profile.username}</p>
          <p className="mt-1 text-sm text-text-secondary">
            Update your public profile and account privacy.
          </p>
        </div>
        <div>
          <label className="block font-semibold" htmlFor="profile-username">
            Username
          </label>
          <input
            id="profile-username"
            autoComplete="username"
            required
            minLength={3}
            maxLength={30}
            pattern="[a-zA-Z0-9._]{3,30}"
            className={inputClass}
            value={values.username}
            disabled={busy}
            onChange={(event) => set("username", event.target.value)}
          />
        </div>
        <div>
          <label className="block font-semibold" htmlFor="profile-bio">
            Bio
          </label>
          <textarea
            id="profile-bio"
            rows={3}
            maxLength={150}
            className={inputClass}
            value={values.bio}
            disabled={busy}
            onChange={(event) => set("bio", event.target.value)}
          />
          <p className="mt-1 text-right text-xs text-text-secondary">
            {values.bio.length}/150
          </p>
        </div>
        <div>
          <label className="block font-semibold" htmlFor="profile-photo">
            Profile picture URL
          </label>
          <input
            id="profile-photo"
            type="url"
            placeholder="https://example.com/photo.jpg"
            maxLength={2048}
            className={inputClass}
            value={values.profile_picture_url}
            disabled={busy}
            onChange={(event) => set("profile_picture_url", event.target.value)}
          />
          <p className="mt-2 text-xs text-text-secondary">
            Use a public HTTP or HTTPS image URL, or leave blank to remove your
            photo. Photo uploads are coming soon.
          </p>
        </div>
        <div className="rounded-xl border border-border p-4">
          <label
            className="flex items-center justify-between gap-4 font-semibold"
            htmlFor="private-account"
          >
            Private account
            <input
              id="private-account"
              type="checkbox"
              className="h-5 w-5 accent-button-primary"
              checked={values.is_private}
              disabled={busy}
              onChange={(event) => set("is_private", event.target.checked)}
            />
          </label>
          <p className="mt-2 text-sm text-text-secondary">
            Only accepted followers can see your posts and connections when
            private. Existing followers stay accepted. Pending requests remain
            for you to review.
          </p>
        </div>
        {error && (
          <p role="alert" className="text-red-400">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-5">
          <Link to="/profile">Cancel</Link>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-button-primary px-6 py-3 font-semibold disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </main>
  );
}
