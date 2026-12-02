import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BACKEND_URL } from "../constants/constants";
import { decodeToken, getToken, deleteToken } from "../utils/tokenOp";

function resolveMediaUrl(url) {
  if (!url) return "";
  if (url.startsWith("blob:") || url.startsWith("http")) return url;
  return `${BACKEND_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export default function Settings({ userId: propUserId }) {
  const { userId: paramUserId, id: paramId } = useParams();
  const navigate = useNavigate();

  const token = getToken();
  const currentUserId = decodeToken()?.id;
  const targetUserId = propUserId ?? paramUserId ?? paramId ?? currentUserId;

  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState("");
  const [pfpFile, setPfpFile] = useState(null);
  const [pfpPreview, setPfpPreview] = useState("");

  const [initialData, setInitialData] = useState({
    username: "",
    bio: "",
  });

  // Username availability & lock state
  const [usernameStatus, setUsernameStatus] = useState("idle"); // "idle" | "checking" | "available" | "taken" | "error"
  const [usernameMessage, setUsernameMessage] = useState("");
  const [lockedUsername, setLockedUsername] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let isMounted = true;

    const loadCurrentSettings = async () => {
      if (!token) {
        navigate("/login");
        return;
      }

      if (!targetUserId) {
        if (isMounted) {
          setError("Unable to determine user account.");
          setLoading(false);
        }
        return;
      }

      try {
        const res = await fetch(`${BACKEND_URL}/users/${targetUserId}`, {
          headers: {
            Authorization: token.startsWith("Bearer ")
              ? token
              : `Bearer ${token}`,
          },
        });

        if (!res.ok) {
          throw new Error(`Failed to load settings (${res.status})`);
        }

        const payload = await res.json();
        if (!isMounted) return;

        const outer = payload.user || {};
        const identity = outer.user || outer;
        const profile = payload.profile || outer;

        const loadedUsername = identity.username || "";
        const loadedBio = identity.bio || "";

        setUsername(loadedUsername);
        setBio(loadedBio);

        setCurrentAvatarUrl(
          resolveMediaUrl(identity.profile_picture_url || ""),
        );
        setInitialData({
          username: loadedUsername,
          bio: loadedBio,
        });
      } catch (err) {
        if (isMounted) {
          setError(err.message);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadCurrentSettings();

    return () => {
      isMounted = false;
    };
  }, [targetUserId, token, navigate]);

  useEffect(() => {
    if (!pfpFile) {
      setPfpPreview("");
      return;
    }

    const objectUrl = URL.createObjectURL(pfpFile);
    setPfpPreview(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [pfpFile]);

  // Check username availability against /usernames/check-username/:username
  useEffect(() => {
    const trimmed = username.trim();

    if (!trimmed || trimmed === initialData.username) {
      setUsernameStatus("idle");
      setUsernameMessage("");
      setLockedUsername("");
      return;
    }

    const controller = new AbortController();
    setUsernameStatus("checking");
    setUsernameMessage("Checking availability...");

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `${BACKEND_URL}/usernames/check-username/${encodeURIComponent(trimmed)}`,
          {
            signal: controller.signal,
            headers: token
              ? {
                  Authorization: token.startsWith("Bearer ")
                    ? token
                    : `Bearer ${token}`,
                }
              : {},
          },
        );

        const data = await res.json().catch(() => ({}));
        const isAvailable = Boolean(data.available ?? data.isAvailable);

        if (res.ok && isAvailable) {
          setUsernameStatus("available");
          setLockedUsername(trimmed);
          setUsernameMessage(
            data.message || "Username is available and locked for your update.",
          );
        } else {
          setUsernameStatus("taken");
          setLockedUsername("");
          setUsernameMessage(
            data.message || "Username is already taken or unavailable.",
          );
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        setUsernameStatus("error");
        setLockedUsername("");
        setUsernameMessage("Could not verify username availability.");
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [username, initialData.username, token]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setError(null);
    setSuccessMessage("");

    if (!file) {
      setPfpFile(null);
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/avif",
    ];
    if (!allowedTypes.includes(file.type)) {
      setError("Choose a JPEG, PNG, WebP, or AVIF image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be 5 MB or less.");
      return;
    }

    setPfpFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage("");

    const trimmedUsername = username.trim();
    const formData = new FormData();
    let hasChanges = false;

    if (trimmedUsername !== initialData.username) {
      if (!trimmedUsername) {
        setError("Username cannot be empty.");
        return;
      }

      if (usernameStatus === "checking") {
        setError("Wait until username availability check finishes.");
        return;
      }

      if (usernameStatus === "taken") {
        setError("Choose an available username before saving.");
        return;
      }

      formData.append("username", trimmedUsername);
      if (lockedUsername === trimmedUsername) {
        formData.append("username_locked", "true");
      }
      hasChanges = true;
    }

    if (bio !== initialData.bio) {
      formData.append("bio", bio);
      hasChanges = true;
    }

    if (pfpFile) {
      formData.append("pfp", pfpFile);
      hasChanges = true;
    }

    if (!hasChanges) {
      setError("No changes to save.");
      return;
    }

    setSaving(true);

    try {
      const res = await fetch(`${BACKEND_URL}/users/${targetUserId}`, {
        method: "PATCH",
        headers: {
          Authorization: token.startsWith("Bearer ")
            ? token
            : `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.message || `Update failed (${res.status})`);
      }

      const outer = data.user || {};
      const identity = outer.user || data.user || {};
      const profile = data.profile || outer;

      const nextUsername = identity.username ?? trimmedUsername;
      const nextBio = identity.bio ?? bio;

      setUsername(nextUsername);
      setBio(nextBio);
      setInitialData({
        username: nextUsername,
        bio: nextBio,
      });

      setUsernameStatus("idle");
      setUsernameMessage("");
      setLockedUsername("");

      if (identity.profile_picture_url) {
        setCurrentAvatarUrl(resolveMediaUrl(identity.profile_picture_url));
      }

      setPfpFile(null);
      setSuccessMessage("Saved only your modified fields.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-bg-primary text-text-primary flex items-center justify-center">
        <span className="text-sm opacity-60 tracking-widest uppercase">
          Loading settings...
        </span>
      </div>
    );
  }

  const displayedAvatar = pfpPreview || currentAvatarUrl;

  const statusColorClass =
    usernameStatus === "available"
      ? "text-emerald-400"
      : usernameStatus === "taken" || usernameStatus === "error"
        ? "text-red-400"
        : "text-text-secondary";

  return (
    <div className="w-full min-h-screen bg-bg-primary text-text-primary px-4 py-8">
      <div className="max-w-xl mx-auto border border-white/10 rounded-2xl p-6 sm:p-8 bg-white/[0.02]">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-semibold tracking-tight">
            Account Settings
          </h1>
          <button
            type="button"
            onClick={() => navigate(`/profile/${targetUserId}`)}
            className="text-sm text-text-secondary hover:text-text-primary transition cursor-pointer"
          >
            Back to Profile
          </button>
        </div>

        {error && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-300">
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Profile Picture Upload */}
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 rounded-full overflow-hidden bg-white/5 border border-white/15 flex items-center justify-center shrink-0">
              {displayedAvatar ? (
                <img
                  src={displayedAvatar}
                  alt={username || "Avatar"}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-2xl font-semibold uppercase opacity-50">
                  {username?.[0] || "?"}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <label className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium rounded-lg bg-white/10 hover:bg-white/15 transition cursor-pointer w-fit">
                <span>Choose Profile Photo</span>
                <input
                  type="file"
                  name="pfp"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <span className="text-xs opacity-60">
                JPG, PNG, WebP, or AVIF up to 5 MB. Metadata stripped on upload.
              </span>
            </div>
          </div>

          {/* Username */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="settings-username"
                className="block text-sm font-medium"
              >
                Username
              </label>
              {lockedUsername && (
                <span className="text-xs font-medium px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Locked: @{lockedUsername}
                </span>
              )}
            </div>
            <input
              id="settings-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-text-primary focus:outline-none focus:border-white/40"
            />
            {usernameMessage && (
              <p className={`mt-1.5 text-xs ${statusColorClass}`}>
                {usernameMessage}
              </p>
            )}
          </div>

          {/* Bio */}
          <div>
            <label
              htmlFor="settings-bio"
              className="block text-sm font-medium mb-2"
            >
              Bio
            </label>
            <textarea
              id="settings-bio"
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Write a short bio..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-text-primary focus:outline-none focus:border-white/40 resize-none"
            />
          </div>

          {/* Submit */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={
                saving ||
                usernameStatus === "checking" ||
                usernameStatus === "taken"
              }
              className="px-6 w-full py-2.5 text-sm font-medium rounded-xl bg-white text-black hover:bg-white/90 disabled:opacity-50 transition cursor-pointer"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
        <button
          onClick={() => {
            deleteToken();
            navigate("/login");
          }}
          className="px-6 mt-2 py-2.5 w-full text-sm font-medium rounded-xl bg-red-500 text-white hover:bg-red-500/90 disabled:opacity-50 transition cursor-pointer"
        >
          Log Out
        </button>
      </div>
    </div>
  );
}
