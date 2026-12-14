# james-palmer.github.io

James Palmer's personal site: an interactive Sydney lounge. The production site is static HTML, CSS and native JavaScript, served directly from the repository root. There is no build step and no runtime dependency.

## Local preview

From the repository root:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Then open <http://127.0.0.1:4173/>.

This is a local preview, not a deployment.

## Review fixtures

The room supports query fixtures for visual checks. They do not persist to storage:

- Daylight, no December lights: `/?time=day&month=1`
- Evening, no December lights: `/?time=evening&month=1`
- December window lights: `/?time=evening&month=12`
- Settled cats on load: `/?cats=settled`
- Sound muted for an automated check: `/?sound=off`
- Paused motion: `/?paused=1`

The header uses icon-only controls: Work, LinkedIn and sound. Work scrolls to the Work section below the room. The sound icon changes between muted and on, with an accessible name and pressed state.

## What is in the room

- **Cats**: click the doorway or the cats to let them out. After they settle, call them back from the same control or Explore.
- **Work**: the Work icon in the header scrolls to the Work section. The five framed prints link directly to the relevant company website (Lehman Brothers opens its Wikipedia page).
- **James**: hover for his tooltip, then click to hear a little more and reach LinkedIn.
- **Lamp and wall switch**: switch between daylight and evening with the desk lamp on.
- **Scarf, padel racket, globe and family drawing**: short interactions, each with a text equivalent in the Explore section below the room.
- **Explore the room**: scrolls to the inline Explore section with actions, shortcut opt-in, pause and reset. There are no modal dialogs.
- **December**: local string lights around the window, based on the Sydney month.

On narrow screens the room uses three manually pannable views — Desk, Sofa and Door. The header remains sticky, so Work is always available.

## Persistence

Stable preferences are stored under `jp.lounge.v1`:

- cat location
- Auto/Day/Evening override
- sound preference (on by default; audio still waits for a browser gesture)
- shortcut opt-in
- pause setting
- December-lights visibility

Transient states (door opening, walking cats, active animations) are not stored. “Reset room” removes only `jp.lounge.v1`.

## Tests

Playwright coverage lives in `lounge/tests/`. It uses a local static server and covers Chromium, Firefox and WebKit at desktop and touch sizes.

```sh
cd lounge/tests
npm install
npx playwright install chromium firefox webkit
npm test
```

Useful subsets:

```sh
npm test -- --project=chromium-desktop
npm test -- --project=chromium-touch
npm test -- --grep "Work scrolls"
```

The configured server starts on port 4173 and reuses an existing local server. Test artifacts are written to `lounge/tests/test-results/` and are ignored by git.

## Files

- `index.html` — semantic reading version, the scene shell, inline Explore and reading sections.
- `style.css` — the room, reading sections, responsive panning and accessible states.
- `lounge/app.js` — state, interactions, sound and persistence.
- `lounge/art/` — locally generated and authored room layers, responsive room image variants and print artwork.
- `lounge/audio/` — original locally synthesised effects.
- `lounge/tests/` — dev-only Playwright coverage.

Legacy pages and folders (`apple/`, `audio/`, `demos/`, `Images/`, `mc/`, `rokt/`) are left in place.

## Asset notes

The room uses locally hosted, original layered artwork and locally synthesised audio. No third-party runtime scripts, fonts, audio or image CDNs are used. The approved room art is not published as a flat screenshot; the site serves a layered, interactive scene.

The existing production analytics host guard is retained in `index.html`. It does not load analytics on localhost or preview hosts.
