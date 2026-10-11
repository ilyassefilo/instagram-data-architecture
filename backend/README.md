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

### Problems found while doing them
* posts.js imports `../../config/db.nosql` , the path is wrong and has no `.js` so the Post model crashes when its loaded. should be `../config/db.nosql.js`
* posts.js has `media: [String]` but the diagram has media as embedded media items, mediaItem.js is ready if we decide to switch
* db.nosql.js is not imported anywhere yet so mongo never connects for now
* user ids are Int in sql but stored as String in mongo (like the diagram), so when saving use `String(user.id)`
* likeOperations has incrementLike / deincrementLike but likes are separate documents in the diagram not a counter, so increment would mean adding a like document
