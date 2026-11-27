import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { commentsRequest } from "../utils/commentsApi";
import { getToken } from "../utils/tokenOp";

const inputClass = "w-full rounded-lg border border-border bg-bg-secondary p-3 text-text-primary focus:outline-none focus:ring-2 focus:ring-button-primary";
const buttonClass = "rounded-lg bg-button-primary px-4 py-2 font-medium text-white hover:bg-button-hover disabled:cursor-not-allowed disabled:opacity-50";

function readDraft(key) {
  try { return sessionStorage.getItem(key) || ""; } catch { return ""; }
}

function saveDraft(key, value) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch { /* The editor still works if browser storage is unavailable. */ }
}

function CommentItem({ comment, busy, onEdit, onDelete, canAct, draftKey }) {
  const editKey = `${draftKey}:edit:${comment._id}`;
  const [editing, setEditing] = useState(() => Boolean(readDraft(editKey)));
  const [text, setText] = useState(() => readDraft(editKey) || comment.text);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const authorName = comment.author?.username || "Deleted user";
  const edited = new Date(comment.updated_at).getTime() > new Date(comment.created_at).getTime();

  async function submit(event) {
    event.preventDefault();
    if (await onEdit(comment._id, text)) {
      saveDraft(editKey, "");
      setEditing(false);
    }
  }

  return (
    <li className="border-b border-border py-5" aria-label={`Comment by ${authorName}`}>
      <div className="flex items-start gap-3">
        {comment.author?.profile_picture_url ? (
          <img src={comment.author.profile_picture_url} alt="" className="h-9 w-9 rounded-full object-cover" />
        ) : <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bg-tertiary">{authorName[0].toUpperCase()}</span>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {comment.author ? <Link to={`/profile/${comment.author.id}`} className="font-semibold hover:underline">{authorName}</Link> : <span className="font-semibold">{authorName}</span>}
            <time className="text-xs text-text-secondary" dateTime={comment.created_at}>
              {new Date(comment.created_at).toLocaleString()}{edited ? " · Edited" : ""}
            </time>
          </div>
          {editing && canAct && comment.can_edit ? (
            <form onSubmit={submit} className="mt-3 space-y-2">
              <label className="sr-only" htmlFor={`edit-${comment._id}`}>Edit comment</label>
              <textarea id={`edit-${comment._id}`} className={inputClass} rows={3} maxLength={2200}
                value={text} disabled={busy} onChange={(event) => {
                  setText(event.target.value); saveDraft(editKey, event.target.value);
                }} />
              <div className="flex gap-3">
                <button type="submit" className={buttonClass} disabled={busy || !text.trim()}>Save changes</button>
                <button type="button" disabled={busy} onClick={() => {
                  setEditing(false); setText(comment.text); saveDraft(editKey, "");
                }}>Cancel</button>
              </div>
            </form>
          ) : <p className="mt-1 whitespace-pre-wrap break-words">{comment.text}</p>}
          {canAct && !editing && (
            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-text-secondary">
              {comment.can_edit && <button type="button" disabled={busy} onClick={() => {
                setText(comment.text); setEditing(true); setConfirmDelete(false);
              }}>Edit</button>}
              {comment.can_delete && !confirmDelete && <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete</button>}
              {comment.can_delete && confirmDelete && <>
                <span>Delete this comment?</span>
                <button type="button" className="text-red-400" disabled={busy} onClick={() => onDelete(comment._id)}>Confirm delete</button>
                <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
              </>}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

// Mount with key={postId} when the surrounding page switches posts.
export default function Comments({ postId }) {
  const draftKey = `comments:draft:${postId}`;
  const [draft, setDraft] = useState(() => readDraft(draftKey));
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  const requestLock = useRef(false);
  const loginUrl = `/login?returnTo=${encodeURIComponent(`/posts/${postId}/comments`)}`;

  useEffect(() => {
    const controller = new AbortController();
    commentsRequest(postId, "", { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) { setPage(data); setNeedsLogin(false); }
    }).catch((err) => {
      if (!controller.signal.aborted) {
        setError(err.message);
        if (err.status === 401 || (err.status === 404 && !getToken())) setNeedsLogin(true);
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [postId, attempt]);

  function retry() {
    setError(""); setLoading(true); setAttempt((value) => value + 1);
  }

  async function loadMore() {
    if (requestLock.current) return;
    requestLock.current = true;
    setLoadingMore(true); setActionError("");
    try {
      const next = await commentsRequest(postId, `?cursor=${encodeURIComponent(page.next_cursor)}`);
      setPage((current) => ({ ...next, comments: [
        ...current.comments,
        ...next.comments.filter((item) => !current.comments.some((existing) => existing._id === item._id)),
      ] }));
    } catch (err) {
      setActionError(err.message);
      if (err.status === 401) setNeedsLogin(true);
      if (err.status === 404) { setPage(null); setError(err.message); }
    } finally { requestLock.current = false; setLoadingMore(false); }
  }

  async function mutate(method, id, text) {
    if (requestLock.current) return false;
    requestLock.current = true;
    setBusy(true); setActionError(""); setNotice("");
    try {
      const result = await commentsRequest(postId, id ? `/${id}` : "", {
        method, ...(text !== undefined ? { body: JSON.stringify({ text }) } : {}),
      });
      setPage((current) => {
        if (method === "POST") return { ...current, total: current.total + 1, comments: [result.comment, ...current.comments] };
        if (method === "PATCH") return { ...current, comments: current.comments.map((item) => item._id === id ? result.comment : item) };
        return { ...current, total: Math.max(0, current.total - 1), comments: current.comments.filter((item) => item._id !== id) };
      });
      if (method === "POST") { setDraft(""); saveDraft(draftKey, ""); }
      if (method === "DELETE") saveDraft(`${draftKey}:edit:${id}`, "");
      setNotice(method === "POST" ? "Comment posted." : method === "PATCH" ? "Comment updated." : "Comment deleted.");
      return true;
    } catch (err) {
      setActionError(err.message);
      if (err.status === 401) setNeedsLogin(true);
      // A deleted comment or changed post visibility needs a fresh read.
      if (err.status === 404) { setPage(null); setError(err.message); }
      return false;
    } finally { requestLock.current = false; setBusy(false); }
  }

  const canAct = Boolean(page?.viewer_id) && !needsLogin;
  return (
    <section aria-label="Post comments" className="mx-auto w-full max-w-2xl">
      <h1 className="text-2xl font-semibold">Comments{page && !error ? ` (${page.total})` : ""}</h1>
      {loading && <p role="status" className="py-6 text-text-secondary">Loading comments…</p>}
      {error && <div className="my-5 space-y-3">
        <p role="alert" className="text-red-400">{error}</p>
        <button type="button" onClick={retry} disabled={loading} className={buttonClass}>Try again</button>
      </div>}
      {needsLogin && <p className="my-4"><Link className="text-button-primary underline" to={loginUrl}>Sign in to continue</Link>. Your draft is saved.</p>}
      {page && !error && <>
        <div className="my-5 rounded-xl border border-border bg-bg-secondary p-4">
          <Link to={`/profile/${page.post.author.id}`} className="font-semibold hover:underline">{page.post.author.username || "Post"}</Link>
          <p className="mt-1 whitespace-pre-wrap break-words text-text-secondary">{page.post.caption || "Join the conversation on this post."}</p>
        </div>
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); mutate("POST", null, draft); }}>
          <label htmlFor="new-comment" className="block font-medium">Add a comment</label>
          <textarea id="new-comment" className={inputClass} rows={3} maxLength={2200} value={draft}
            placeholder="Write a comment…" disabled={busy}
            onChange={(event) => { setDraft(event.target.value); saveDraft(draftKey, event.target.value); }} />
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-text-secondary">{draft.length}/2,200</span>
            {canAct ? <button type="submit" className={buttonClass} disabled={busy || loadingMore || !draft.trim()}>
              {busy ? "Saving…" : "Post comment"}
            </button> : <Link to={loginUrl} className="text-button-primary underline">Sign in to comment</Link>}
          </div>
        </form>
        <p role="status" className="mt-3 min-h-6 text-sm text-text-secondary">{notice}</p>
        {actionError && <p role="alert" className="my-3 text-red-400">{actionError}</p>}
        {!page.comments.length && <p className="py-8 text-center text-text-secondary">No comments yet. Start the conversation.</p>}
        <ul aria-label="Comments list">
          {page.comments.map((comment) => <CommentItem key={comment._id} comment={comment} draftKey={draftKey}
            busy={busy || loadingMore} canAct={canAct}
            onEdit={(id, text) => mutate("PATCH", id, text)} onDelete={(id) => mutate("DELETE", id)} />)}
        </ul>
        {page.next_cursor && <button type="button" className="mt-5 text-button-primary" disabled={busy || loadingMore || needsLogin} onClick={loadMore}>
          {loadingMore ? "Loading…" : "Load more comments"}
        </button>}
      </>}
    </section>
  );
}
