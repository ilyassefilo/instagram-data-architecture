# Documentation Of Frontend
This will contain any major changes that the whole team must know to procced in the frontend.

# Updates from Rayane (login and register)
* register page created, fields in it, added 1 second animation as a success message then redirects to /login. it sends POST /users,
* login page redesigned to match instagram: background color change in left section, added a webp light picture, and a register button. 
* logo and images: the login and register pages now use /login-logo.webp (6 KB) instead of APP_LOGO, because ig_logo.png is 791 KB and has artifacts in it. ig_logo.png and APP_LOGO are NOT deleted or changed, if you prefer them its just replacing the src in Login.jsx and Register.jsx
* new files in public/ : login-logo.webp and login-hero.webp, both cropped from a screenshot of instagram's login page, so they are instagram's artwork.
* register detects a duplicate user by matching "unique constraint" in the backend error text, if the backend error message changes this check needs updating