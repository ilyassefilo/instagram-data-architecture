# Documentation Of Frontend
This will contain any major changes that the whole team must know to procced in the frontend.

# Updates from Rayane (login and register)
* register page created, fields in it, added 1 second animation as a success message then redirects to /login. it sends POST /users,
* login page redesigned to match instagram: background color change in left section, added a webp light picture, and a register button. 
* logo and images: the login and register pages now use /login-logo.webp (6 KB) instead of APP_LOGO, because ig_logo.png is 791 KB and has artifacts in it. ig_logo.png and APP_LOGO are NOT deleted or changed, if you prefer them its just replacing the src in Login.jsx and Register.jsx
* new files in public/ : login-logo.webp and login-hero.webp, both cropped from a screenshot of instagram's login page, so they are instagram's artwork.
* register detects a duplicate user by matching "unique constraint" in the backend error text, if the backend error message changes this check needs updating

---

## Profile and login integration — additions (2026-11-25)

The original team documentation above is preserved. The following additions describe the current profile/login integration.

See the [team setup, usage guide and placeholder notice](../README.md). `/profile` opens the signed-in account, `/profile/:userId` opens another account, and `/settings` edits the signed-in profile. Login returns to the requested profile/settings/comments page or opens `/profile` by default.

Use `useAuth()` for session state and `apiRequest()` for new API calls. Profile header, editing, posts, follows and request approval are integrated. Saved/tagged, highlights/archive, messages and the other navigation destinations are explicit coming-soon placeholders. Replace those placeholders only when the corresponding components/APIs exist. See the root README's integration map for their files.

Run `npm run build` and `npm run lint`; backend scripts include the real-browser profile/comments tests.

Update to the earlier registration note: duplicate usernames/emails are now detected using HTTP `409`, rather than matching "unique constraint" in error text. Other validation errors display the backend's `message`.

### Instagram logo assets — addition (2026-11-25)

The desktop sidebar and mobile header now use the 2026 Instagram wordmark SVG instead of styled text. The narrow sidebar uses the white camera glyph from Meta's official logo pack. Both assets are served locally from `public/`; the black wordmark is displayed in white on the existing dark theme using CSS inversion, preserving its paths and proportions.

- Wordmark release: [Meta's August 13, 2026 announcement](https://www.meta.com/design-at-meta/blog/the-new-instagram-brand-identity/).
- Wordmark SVG source: [Wikimedia Commons — Instagram wordmark (2026)](https://commons.wikimedia.org/wiki/File:Instagram_wordmark_(2026).svg), attributed to Meta Platforms, Koto and MCKL.
- Camera glyph source: [Meta's Instagram brand resources](https://www.meta.com/brand/resources/instagram/instagram-brand/), `01 Static Glyph/02 White Glyph/Instagram_Glyph_White.svg` from the linked logo pack.
- Local files: `public/instagram-wordmark-2026.svg` and `public/instagram-glyph-white.svg`.
