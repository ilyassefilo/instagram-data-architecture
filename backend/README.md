# Documentation Backend
This will contain any major changes that the whole team must know to procced in the frontend.

## Folder Structure 
each function that will help to acheive something small but too repetitive we will put it at utils folder , like **generateToken** , like verifying data and all of things.

## Usage of Middleware 
The middlware are a piece of code that intercept the request before reaching it's final destination. we have 2 big ones in this (and I am pretty sure we won't need another one other than them)
* authMiddlware : This does check token is valid or not , what we mean by a valid token , first it have to match our way of making tokens (which means , it must comes from our backend).
* rbac : This one check the role of the user to check if we have the nessery role to access the resource.

* New branch created : Rayane_branch

## Models (MongoDB)
the empty model files are filled, following the Mongo DB diagram (data/Mongo DB.png), no extra fields
* likes : post_id (ObjectId of the post) , user_id (the sql user id as a string) , created_at. a user can like the same post only once (unique index on post_id + user_id)
* comments : post_id , author_id (sql user id as a string) , text , created_at , updated_at
* follow : follower_id , following_id , status ("pending" or "accepted") , created_at , accepted_at (empty while pending). one follow per pair (unique index)
* mediaItem : url , kind ("image" or "video") , thumbnail_url , width , height , duration_seconds (videos only). its a schema not a model, its meant to be embedded inside the post media like the diagram says

### Updates from Rayane
* user ids in sql are int, but in nosql, they are stored as 'string' in mongo, so when saving, it needs to be converted before saving (String(user.id))

---

## Profile and login integration — additions (2026-11-25)

The original team documentation above is preserved. The following additions describe the current profile/login integration.

See the [team setup, API guide and placeholder notice](../README.md) before integrating profile-related features. Profile/login handlers use the existing SQL and MongoDB schemas. `authMiddleWare` now verifies both the JWT and an active SQL account; it accepts raw and Bearer authorization headers. `GET /users/:id` returns a combined public profile, and unfollow returns `204` without a body. Run `npm test` for profile/auth and comments API regressions.


## Post media uploads

- POST /posts requires authentication and multipart/form-data.
- Text fields: type (image, carousel, reel), optional caption.
- File field: media; at least one file, maximum 10 files.
- Maximum file size: 50 MB.
- Allowed formats: JPG, JPEG, PNG, WEBP, MP4, WEBM, MOV.
- POST returns the created post, including stored media paths.
- Retrieve uploaded files through GET /posts/:id/media/:index.
- Media indexes start at 0. Private media requires an authorized token.
- Deleted posts cannot serve media; files remain stored.
- Local /uploads/... paths are storage references, not public URLs.
- File validation checks extensions and declared MIME types.
- This upload flow does not strip video metadata.