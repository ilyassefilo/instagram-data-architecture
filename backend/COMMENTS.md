# Comments integration

Open `/posts/<MongoDB post ID>/comments` in the frontend. The page includes the post author/caption, paginated comments, and a composer. `Comments` can also be embedded in a future post/feed component with `key={postId}` and `postId`.

The profile integration now links post-grid tiles to this comments page, and author names link back to profiles. The home route opens the signed-in profile; a feed is still a placeholder. See the [team guide](../README.md) for profile/login routes and integration boundaries.

## Behavior

- Flat comments only. Authors can edit and delete their own comments. Post owners do not gain moderation permissions over other authors' comments.
- Public posts can be read by guests. Private posts require the owner or an accepted follower. Missing, deleted, or inaccessible posts return `404` from comments endpoints.
- All writes require an active SQL user and the existing JWT in a raw or Bearer `Authorization` header. The server derives `author_id` from that identity; submitted ownership/post/timestamp fields cannot override it.
- Text is trimmed, must be nonempty, and has a 2,200-character limit. It is rendered as plain text in React.
- Author IDs remain SQL IDs stored as strings in MongoDB. Responses include only public author fields; missing authors display as “Deleted user.”
- Mongoose maintains `created_at`/`updated_at`. The `{ post_id: 1, created_at: -1, _id: -1 }` index supports newest-first cursor pagination. Creation order remains stable when editing.
- Comments remain stored when a post is soft-deleted but cannot be read or mutated through these endpoints. Deleting a comment permanently removes it.
- The UI saves new and edited drafts in tab-local session storage. An expired session clears the stale token and offers login with a return to the same comments page. Mutations update the visible list after server confirmation; failures retain the draft.

## API

| Method | Path | Success |
| --- | --- | --- |
| GET | `/posts/:postId/comments?limit=20&cursor=...` | `200`: `{ post, viewer_id, comments, total, next_cursor }` |
| POST | `/posts/:postId/comments` | `201`: `{ comment }` |
| PATCH | `/posts/:postId/comments/:commentId` | `200`: `{ comment }` |
| DELETE | `/posts/:postId/comments/:commentId` | `204`, no body |

POST/PATCH accept `{ "text": "Your comment" }`. `limit` is 1–100; pass the returned opaque `next_cursor` to load the next page. A comment includes `_id`, `post_id`, `author_id`, `text`, timestamps, `author`, `can_edit`, and `can_delete`. `author` is `{ id, username, profile_picture_url }` or `null`. Permissions are enforced on the server regardless of UI flags.

Errors use `{ "message": "..." }`: `400` invalid input, `401` invalid/missing session or inactive user, `403` ownership violation, `404` unavailable post/comment, `500` service failure. A supplied expired token also returns `401` on a public read so the UI can recover the session.

## Local setup and verification

Use the existing backend/frontend environment configuration: `MONGO_URI`, `DATABASE_URL`, `JWT_SECRET_KEY`, and `VITE_BACKEND_URL_LOCATION`. Users need an active profile. Test posts must have MongoDB ObjectIds, a real SQL author ID, and `is_deleted: false`; the existing population scripts do not consistently create these, so create development users/posts through the existing APIs.

From `backend`, run `npm run test:comments`. The integration suite requires `mongod` on PATH (or `MONGOD_BINARY`). It starts the actual Express application against temporary MongoDB and SQLite databases, applies the existing Prisma schema to the temporary SQLite file, and removes its databases/processes afterward. It never loads the project's `.env` or writes to development databases.

`npm run test:comments:browser` additionally requires Playwright and its Chromium browser. If Playwright is installed outside this project, set `COMMENTS_PLAYWRIGHT_MODULE` to its `index.mjs`. `COMMENTS_CHROMIUM_PATH` can select an installed browser, and `COMMENTS_SCREENSHOT_PATH` optionally saves a mobile screenshot. The suite starts Vite pointing to the isolated API and exercises login, drafts, create/reload/edit/delete, ownership controls, expired sessions, failed requests, pagination, private access, and mobile overflow.

The browser tests do not require adding a runtime dependency. Existing `npm run build` in `frontend` verifies the production build.
