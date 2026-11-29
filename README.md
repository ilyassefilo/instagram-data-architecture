# instagram-data-architecture

jsonwebtoken : generation tokens
mongodb : mongodb
mongoose : interation with it
bcryptjs : hashing
cors : cros orgin , request comming from different origins

sequalize : postgres in js

test new commit branch



---

## Profile and login integration — additions (2026-11-25)

The original project notes above are preserved. This addition documents the implemented profile/login integration and its placeholders. Where older notes differ, this guide describes the current code (including Prisma/SQLite for accounts).

React + Vite + Tailwind frontend, Express backend, Prisma/SQLite for accounts, and MongoDB/Mongoose for posts, comments and follows. The profile feature uses both frontend and backend; no database schema migration was introduced for this integration.

## Original component restoration (2026-11-29)

The profile and login components were restored from `6e33992`, before the broad rewrite in `0020706`. `Profile.jsx` keeps its original prop-based inputs, fetch logic, follower-count updates and layout; `ProfileActions.jsx` keeps its separate follow/unfollow handlers and validation; `ProfileHeader.jsx` keeps its original styling, name rendering and image fallback. Small callbacks connect editing and connection lists, and a content slot attaches the additional profile features. `ProfilePage.jsx` adapts routes/session state to those original props; `ProfileExtras.jsx` contains the previously added posts, tabs and follow-request UI.

`Login.jsx` retains its original form and submission flow, with an allowed return-path redirect. The original username login and follow/unfollow backend handlers are back in `userRoutes.js`. Login also checks active-account status to match the session API. Existing session verification, profile response mapping, privacy enforcement and additional endpoints remain connected. The source versions can be compared with `git diff 6e33992 -- frontend/src/pages/Profile.jsx frontend/src/pages/ProfileHeader.jsx frontend/src/components/ProfileActions.jsx frontend/src/pages/Login.jsx`.

## Team notice: working features and placeholders

The profile follows Instagram's dark desktop/sidebar and mobile layouts. **A visible control is not necessarily a completed feature:** the following boundaries are intentional so teammates can integrate their components later.

| Area | Current behavior |
| --- | --- |
| Register / login | Working. Register then sign in with your username (the original login contract). A successful login opens your profile or returns to the profile/settings/comments page that requested authentication. |
| Session | Working. The server verifies the JWT and active account. Reload restores the session, logout clears it, and invalid/expired sessions return protected pages to login. |
| Profile header | Real username, bio, avatar URL, post count, accepted follower/following counts and privacy state. |
| Edit profile | Working for username, bio (150 characters), profile picture URL and privacy. Only the owner can edit. |
| Profile picture | Public HTTP(S) image URLs work; blank removes the photo. **File upload/cropping is not implemented.** Failed images show an initial. |
| Posts tab | Paginated real, non-deleted posts, with a three-column grid. Clicking a tile opens the existing comments page. Missing/unusable media displays a caption/preview placeholder. |
| Follow / unfollow | Working. Public follows are accepted immediately. Private follows become requests. “Following” unfollows; “Requested” cancels the request. |
| Follow requests | Working. The profile owner opens “View follow requests” and accepts or declines requests. |
| Followers / following | Working, paginated lists linking to profiles. Hidden from viewers who cannot access a private account. |
| Saved / tagged tabs | **Placeholders.** They display “Coming soon”; saved appears only on your own profile. No saved/tagged data is fetched or created. |
| New highlight / View archive | **Placeholders.** They display a coming-soon notice. No stories are created or archived. |
| Home feed, Search, Explore, Reels, Messages, Notifications, Create | **Navigation placeholders.** Clicking displays a coming-soon notice. The existing post API remains available, but a post creation UI/feed/media viewer is outside this change. |
| Message button | **Placeholder.** No conversation is created or sent. |
| Full name, website, verification badges, professional dashboard | Not displayed or invented: there are no corresponding persisted fields/workflows in the current schema. |

Do not replace missing features with fake counts, fake posts, or successful-looking actions. Keep the notices until the real feature is wired in. This is a student project, not the official Instagram service.

## Run locally

Use Node.js 22.12+ and a running MongoDB instance. From the repository root:

```sh
cd backend
npm ci --ignore-scripts
cp .env.example .env
# Set a fresh JWT_SECRET_KEY and your own MongoDB connection string in .env.
npx prisma generate
npx prisma db push
npm run dev
```

For an existing `.env`, preserve its values instead of overwriting it. `prisma db push` is for creating/updating your development database; do not point setup/test commands at shared production data. The supplied Prisma schema currently uses **SQLite**, even though older project notes mention PostgreSQL. `DATABASE_URL=file:./demo.db` resolves relative to `backend/prisma/schema.prisma`.

In another terminal:

```sh
cd frontend
npm ci --ignore-scripts
cp .env.example .env
npm run dev
```

Open the URL Vite prints (normally `http://localhost:5173`). The frontend API URL defaults to `http://localhost:5000`; set `VITE_BACKEND_URL_LOCATION` if your API uses another address. Restart Vite after changing its environment.

Create an account at `/register`, then log in. Imported users may lack usable credentials/active profiles; register fresh development accounts for manual testing rather than assuming imported data can sign in. Account passwords are bcrypt hashes, never plaintext.

## Profile and login walkthrough

1. Open `/profile` while signed out; it redirects to login. Register if needed and sign in. The profile shows your real account.
2. Choose **Edit profile**, change the bio/avatar URL/privacy, save, then reload to check persistence. Username changes take effect for future logins; your existing session remains valid by user ID.
3. Open `/profile/<numeric SQL user ID>` to view another user. Use this URL directly until Search/Explore is implemented. Post/comment author names also link to profiles.
4. For public accounts, **Follow** becomes **Following**. Click it again to unfollow. Counts include accepted relationships only.
5. For a private account, **Follow** becomes **Requested**. Sign in as the recipient in another browser context, open **View follow requests**, and accept or decline. Refresh the requester’s profile page to see an approval made in another session; no realtime updates are implemented.
6. Accepted followers can view private posts/connections. Unfollowing removes access. Changing privacy leaves existing accepted followers intact; pending requests remain pending for manual review, even if the account becomes public.
7. Choose a post to open its comments. Login from comments still returns to that post and preserves comment drafts.
8. **Log out** clears the session. Public profiles/comments remain readable as a guest; your profile and settings require login.

## Integration map for teammates

| Responsibility | Files |
| --- | --- |
| App routes / authentication gate | `frontend/src/App.jsx` |
| Session verification / logout / cross-tab changes | `frontend/src/auth/AuthProvider.jsx`, `AuthContext.js`, `utils/tokenOp.js` |
| API requests / allowed login return paths | `frontend/src/utils/api.js` |
| Instagram-style shell / placeholder navigation | `frontend/src/components/AppLayout.jsx` |
| Original profile component | `frontend/src/pages/Profile.jsx` |
| Route/session adapter and additional profile features | `frontend/src/pages/ProfilePage.jsx`, `frontend/src/components/ProfileExtras.jsx` |
| Header / actions / lists / post grid | `pages/ProfileHeader.jsx`, `components/ProfileActions.jsx`, `ProfilePeople.jsx`, `ProfilePosts.jsx` |
| Profile editor | `frontend/src/pages/Settings.jsx` |
| Original login handler | `backend/src/routes/userRoutes.js` |
| Registration handler | `backend/src/routes/authRoutes.js`, mounted under `/users` by `userRoutes.js` |
| Profile / follow / request APIs | `backend/src/routes/userRoutes.js` |
| Profile access and response mapping | `backend/src/utils/profileOperations.js` |
| JWT and active-account validation | `backend/src/middleware/authMiddleWare.js` |
| Direct-post privacy enforcement | `backend/src/routes/postRoutes.js` |

Use `useAuth()` for the signed-in user, and `apiRequest()` for new authenticated frontend calls. Decoding a token in the browser is never authorization. The server derives ownership from its verified identity. Do not pass a client-supplied user ID as proof of ownership.

The SQL `User` holds `username`, `bio`, `profile_picture_url`; `Profile` holds `is_private`, account status and role; `LoginCredentials` holds private credentials. MongoDB follow/post author IDs must remain **strings containing SQL user IDs**. Post media currently uses `String[]` URLs, not the unused embedded media-item schema. This grid supports public HTTP(S) media URLs; storage keys/local upload paths need a media-serving integration before they can render.

`GET /users/:id` now returns the **public combined profile**, not the raw SQL Profile record. Consumers must use `user.id` (not `user.user_id`). Credentials, roles and account status are not returned publicly. Both legacy raw `Authorization: <token>` and `Authorization: Bearer <token>` work; new calls use Bearer. Login returns `{ token }` as before. `DELETE /users/:id/follow` uses the original **200 with a JSON message** response, or **404** when the relationship does not exist.

To wire placeholders: replace the corresponding notice in `AppLayout` or `ProfileExtras`, or replace the saved/tagged/highlight branches in `ProfileExtras`. Keep private-profile checks on the backend when adding any feed, media or connection endpoint. Image/media URLs themselves are not signed or protected by these JSON endpoints; private media delivery requires a storage/authentication design of its own.

## API reference

All errors return `{ "message": "..." }`. Profile/posts/connection reads allow guests for public accounts; any supplied JWT must be valid and belong to an active user. Mutations and `/users/me*` require authentication.

| Method | Route | Response / request |
| --- | --- | --- |
| POST | `/users` (also `/users/register`) | Register `{ username, email, password, phone_number? }`; `201 { userId, message }`. |
| POST | `/users/login` | `{ username: "your_username", password }`; `200 { token }`. |
| GET | `/users/me` | `{ user: { id, username, bio, profile_picture_url, is_private } }`. |
| GET | `/users/:id` | `{ user, viewer_id }`; public user fields plus `posts_count`, `followers_count`, `following_count`, `is_private`, `is_own_profile`, `follow_status`, `can_view_posts`. |
| PATCH | `/users/:id` | Owner only; any nonempty subset of `{ username, bio, profile_picture_url, is_private }`. Other fields rejected. Returns refreshed profile. |
| GET | `/users/:id/posts` | `{ posts, next_cursor }`; private accounts require owner/accepted follower. |
| GET | `/users/:id/followers` or `/following` | `{ users, next_cursor }`; same privacy rule. |
| POST | `/users/:id/follow` | `201 { newFollow }`; `status` is `accepted` or `pending`. Duplicate is `409`. |
| DELETE | `/users/:id/follow` | Unfollow/cancel; `200 { message }`, or `404` when absent. |
| GET | `/users/me/requests` | Pending incoming requests, `{ users, next_cursor }`. |
| PATCH | `/users/:id/request` | Recipient accepts/declines the request **from** `:id`: `{ action: "accept" }` or `{ action: "decline" }`. |

Paginated profile endpoints accept `limit=1..50` (default 12) and the returned `cursor`; rows are ordered by Mongo ObjectId descending. IDs must be positive SQL integers. Status codes: `400` validation, `401` session, `403` ownership/private access, `404` missing/inactive user/request/post, `409` duplicate, `500` service failure. Private direct-post/comments URLs return `404` to conceal post existence.

Email is normalized to lowercase, and new phone numbers have spaces/hyphens removed. Usernames are case-sensitive. Legacy imported phone numbers may need normalization. Login uses the original case-sensitive username lookup; email and phone login are not supported. JWTs expire after one hour; refresh tokens/password reset, production rate limits, and cookie-based sessions are not implemented in this project.

## Verification

```sh
cd frontend
npm run build
npm run lint
```

```sh
cd backend
npm test                       # Profile/auth + existing comments API regressions
npm run test:profile
npm run test:profile:browser
npm run test:comments:browser
```

API suites require `mongod` on PATH (or `MONGOD_BINARY`). Browser suites also require Playwright and Chromium; an external installation can be selected with `COMMENTS_PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs` and `COMMENTS_CHROMIUM_PATH=/absolute/path/to/browser`. `PROFILE_SCREENSHOT_DIR` optionally saves desktop/mobile screenshots to an existing directory. Browser tests are separate from `npm test` to avoid making Chromium mandatory for API-only work.

All suites launch the actual Express application with isolated temporary SQLite/MongoDB databases and clean up after themselves. They do not load the project's `.env` or alter development data. Coverage includes registration/login, validation, session recovery, edit persistence/ownership, follow/approval/cancellation, privacy across profile/post/comments, pagination, placeholders, mobile overflow, and the existing comments flow. See [backend/COMMENTS.md](backend/COMMENTS.md) for detailed comments behavior.
