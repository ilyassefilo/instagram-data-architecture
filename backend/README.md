# Documentation Backend
This will contain any major changes that the whole team must know to procced in the frontend.

## Folder Structure 
each function that will help to acheive something small but too repetitive we will put it at utils folder , like **generateToken** , like verifying data and all of things.

## Usage of Middleware 
The middlware are a piece of code that intercept the request before reaching it's final destination. we have 2 big ones in this (and I am pretty sure we won't need another one other than them)
* authMiddlware : This does check token is valid or not , what we mean by a valid token , first it have to match our way of making tokens (which means , it must comes from our backend).
* rbac : This one check the role of the user to check if we have the nessery role to access the resource.



## Models (MongoDB)
the empty model files are filled, following the Mongo DB diagram (data/Mongo DB.png), no extra fields
* likes : post_id (ObjectId of the post) , user_id (the sql user id as a string) , created_at. a user can like the same post only once (unique index on post_id + user_id)
* comments : post_id , author_id (sql user id as a string) , text , created_at , updated_at
* follow : follower_id , following_id , status ("pending" or "accepted") , created_at , accepted_at (empty while pending). one follow per pair (unique index)
* mediaItem : url , kind ("image" or "video") , thumbnail_url , width , height , duration_seconds (videos only). its a schema not a model, its meant to be embedded inside the post media like the diagram says

``` bash
npx prisma migrate dev --name init
npx prisma migrate deploy
npx prisma generate   
```

## Comments

Comments are mounted on `/posts/:postId/comments` in `src/app.js` and embedded directly inside `frontend/src/pages/RenderPost.jsx` (at `/posts/:postId`) as well as toggleable inline on `/reels`. See [COMMENTS.md](./COMMENTS.md) for the full comments API, permissions, and behavior.

## Pagination

List endpoints use cursor-based pagination (via `src/utils/pagination.js`) to prevent unbounded queries:

- **Query parameters**:
  - `limit`: integer between `1` and `100` (default `20`). Invalid values return `400`.
  - `cursor`: opaque cursor returned as `next_cursor` from the previous page (`null` when no more items exist).
- **`GET /users`** *(auth required)*:
  - Optional `search` query parameter to filter by username substring.
  - Uses numeric user ID cursor (`cursor=<last_user_id>`), ordered by `id ASC`.
  - Returns `{ users, total, limit, next_cursor }` with public user/profile fields only (never `login_credentials`).
- **`GET /users/suggestions`** *(auth required)*:
  - Returns a paginated list of users the authenticated viewer is not following yet (excludes self and any existing `Follow` records).
  - Uses numeric user ID cursor (`limit` 1–100, default `20`), ordered by `id ASC`.
  - Returns `{ users, total, limit, next_cursor }`.
  - Cached in Redis for **20s TTL** per viewer (`users:suggestions:viewer:<id>:...`) and invalidated on follow/unfollow, user creation, and profile updates.
- **`GET /likes/:id`** *(auth required, `:id` is `post_id`)*:
  - Uses opaque `(created_at, _id)` base64url cursor, ordered newest-first.
  - Hydrates each like with public `user` info (`{ id, username, bio, profile_picture_url }`).
  - Returns `{ post_id, count, likedByMe, likes, next_cursor }`. `likedByMe` is computed server-side for the authenticated viewer so clients do not need to scan all likes.
- **`GET /reels`** *(auth required)*:
  - Optional `type` query parameter (if omitted or `"all"`, returns all non-deleted post types; otherwise filters by `type`).
  - Optional `search` query parameter (case-insensitive substring match on `caption`) and `author_id` filter.
  - Enriches each post with public `author` info (`{ id, username, profile_picture_url }`).
  - Uses opaque `(created_at, _id)` base64url cursor, ordered newest-first.
  - Returns `{ posts, total, next_cursor }`.
- **`GET /users/:id/followers`** and **`GET /users/:id/following`** *(auth required)*:
  - Paginated accepted follow relationships using `(created_at, _id)` base64url cursor (`limit` 1–100, default `20`).
  - Enforces private account access (`403` if target is private and viewer is neither self nor an accepted follower).
  - Returns `{ followers, total, next_cursor }` or `{ following, total, next_cursor }` with public user fields (`id`, `username`, `bio`, `profile_picture_url`, `followed_at`).
- **`GET /posts/:postId/comments`**:
  - Uses opaque `(created_at, _id)` base64url cursor, ordered newest-first (`{ post, viewer_id, comments, total, next_cursor }`).

## Frontend Pages (Home, Search, Reels, Post, Profile)

- **Home (`/`)**: Infinite-scroll feed (`frontend/src/pages/Home.jsx`) fetching 10 posts per batch (`GET /reels?limit=10&cursor=...`) via `IntersectionObserver` with a "Load more" fallback button.
- **Search (`/search`)**: Search page (`frontend/src/pages/Search.jsx`) that fetches up to **10 matching users** (`GET /users?search=...&limit=10`) and **12 posts by caption** (`GET /reels?search=...&limit=12&type=all`), with filter tabs (**All Results**, **Users**, **Posts**) and per-tab "Load more" cursor pagination.
- **Discover (`/discover`)**: Network expansion page (`frontend/src/pages/Discover.jsx`) listing paginated users the viewer does not follow yet (`GET /users/suggestions?limit=20`) with inline Follow/Following actions.
- **Reels (`/reels`)**: Scrollable infinite-scroll reels feed (`frontend/src/pages/Reels.jsx`) fetching `GET /reels?type=reel&limit=10&cursor=...` with inline like toggles, a paginated **View Likes** modal (`GET /likes/:id?limit=15&cursor=...`), inline comments, and links to `/posts/:postId`.
- **Post (`/posts/:postId`)**: `RenderPost` (`frontend/src/pages/RenderPost.jsx`) handles likes and embeds `<Comments />` directly in the post view.
- **Profile (`/profile/:id`)**: Clicking **followers** or **following** opens a paginated dialog (`GET /users/:id/followers?limit=15` / `GET /users/:id/following?limit=15`) with "Load more" cursor pagination.

## Cache Layer (Redis)

- Implemented in `src/config/redis.js` and `src/utils/cache.js` using `redis` (`REDIS_URL`, defaulting to `redis://127.0.0.1:6380` matching `docker-compose.yml`), with a bounded in-memory LRU fallback (`maxFallbackEntries = 1000`) if Redis is unavailable.
- Read endpoints return an `X-Cache: HIT | MISS` header:
  - `GET /users`, `GET /users/profile/:id`, `GET /users/:id`, `GET /users/:id/followers`, `GET /users/:id/following`, `GET /reels`: **20s TTL**
  - `GET /reels/:id`: **30s TTL**
  - `GET /likes/:id`, `GET /posts/:postId/comments`: **15s TTL**
- Mutations (`POST`/`PATCH`/`DELETE` on users, follows, reels, likes, comments) invalidate affected keys via `SCAN` + `DEL` (`cache.delByPrefix(...)`).

## Rate Limiter

- Implemented in `src/middleware/rateLimiter.js` and mounted globally in `src/app.js`.
- Uses a **sliding window** of **60 requests per minute** (`60_000 ms`) backed by Redis sorted sets (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`, `PEXPIRE`) with an in-memory sliding-window fallback.
- Emits `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset` headers on all responses, and returns `429 Too Many Requests` with `Retry-After` when exceeded.

## Profile Follow Status (`is_following`)

When checking a user's profile or details:

- **`GET /users/profile/:id`** *(auth required)*:
  - Validates `:id` (`400` if invalid, `404` if not found).
  - Queries MongoDB `Follow` for `{ follower_id: viewerId, following_id: targetId }` when viewing another user.
  - Returns `is_following` (`true` only when `status === "accepted"`, `false` otherwise or when viewing self) and `follow_status` (`"accepted"`, `"pending"`, or `null`) both on `user` (`data.user.is_following`) and at the top level.
- **`GET /users/:id`** *(auth required)*:
  - Returns `{ user, isFollowing, is_following, follow_status }` using the same accepted-follow check.
- **`DELETE /users/:id/follow`** *(auth required)*:
  - Removes the follow relationship and decrements `followers_count` / `following_count` (clamped at `0`) when the removed follow had `status === "accepted"`.


docker run -d --name instagram-redis -p 6379:6379 redis