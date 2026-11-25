import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../utils/api";

export default function ProfilePeople({ userId, kind, onClose, onChange }) {
  const dialog = useRef(null);
  const [page, setPage] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const path =
    kind === "requests" ? "/users/me/requests" : `/users/${userId}/${kind}`;
  const title =
    kind === "requests"
      ? "Follow requests"
      : kind === "followers"
        ? "Followers"
        : "Following";
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setPage(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [path, attempt]);
  async function loadMore() {
    setBusy(true);
    setError("");
    try {
      const next = await apiRequest(`${path}?cursor=${page.next_cursor}`);
      setPage((current) => ({
        ...next,
        users: [
          ...current.users,
          ...next.users.filter(
            (user) => !current.users.some((item) => item.id === user.id),
          ),
        ],
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function respond(id, action) {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/users/${id}/request`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      setPage((current) => ({
        ...current,
        users: current.users.filter((user) => user.id !== id),
      }));
      await onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      aria-labelledby="people-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-bg-secondary p-0 text-text-primary backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between border-b border-border p-4">
        <h2 id="people-title" className="font-semibold">
          {title}
        </h2>
        <button aria-label="Close list" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="max-h-[60vh] overflow-auto p-4">
        {!page && !error && <p role="status">Loading…</p>}
        {error && (
          <div className="mb-4">
            <p role="alert" className="text-red-400">
              {error}
            </p>
            <button
              onClick={() => setAttempt((value) => value + 1)}
              className="text-button-primary"
            >
              Try again
            </button>
          </div>
        )}
        {page?.users.length === 0 && (
          <p className="py-6 text-center text-text-secondary">
            {kind === "requests"
              ? "No pending follow requests."
              : `No ${kind} yet.`}
          </p>
        )}
        <ul className="space-y-4">
          {page?.users.map((user) => (
            <li
              key={user.id}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <Link
                onClick={onClose}
                to={`/profile/${user.id}`}
                className="flex min-w-0 items-center gap-3"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bg-tertiary"
                >
                  {(user.username || "U")[0].toUpperCase()}
                </span>
                <span className="break-all font-semibold">{user.username}</span>
              </Link>
              {kind === "requests" && (
                <div className="flex gap-2">
                  <button
                    disabled={busy}
                    onClick={() => respond(user.id, "accept")}
                    className="rounded-lg bg-button-primary px-3 py-2 text-sm disabled:opacity-50"
                  >
                    Accept
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => respond(user.id, "decline")}
                    className="rounded-lg bg-bg-tertiary px-3 py-2 text-sm disabled:opacity-50"
                  >
                    Decline
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {page?.next_cursor && (
          <button
            disabled={busy}
            onClick={loadMore}
            className="mt-6 text-button-primary"
          >
            {busy ? "Loading…" : "Load more people"}
          </button>
        )}
      </div>
    </dialog>
  );
}
