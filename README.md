# Pour

A calm color-sorting puzzle. Pour the colors between glass bottles until each one holds a single color.

Its look (paper tones, Cormorant Garamond, light and dark themes), menu and app setup match our Sandfall and Untangle games.

## How to play
- **Tap a bottle** to pick it up, then **tap another** to pour into it. Liquid only pours onto the same color, or into an empty bottle, and only as much as fits (4 layers per bottle).
- A bottle with 4 layers of one color gets a cork and is done. Sort every color to finish the level.
- **Mystery levels:** from level 6, every third level hides the layers under the top one (**?**). A hidden layer shows itself once everything above it has been poured off. From level 15 the levels in between hide some bottles too.
- **Undo** takes back your last pour (5 per level). Layers you've already uncovered stay uncovered.
- **Bottle** adds one empty bottle (once per level).
- **Hint** (lightbulb, top left) marks a pour that leads to a solution. If the level can't be solved from where you are, it says so, so you know to undo or add a bottle.

**Menu:** the game opens on a title screen (Play / Continue, Restart level, Settings, Install app, New game). The pause button (top left) or Esc opens the same menu during play. Switching away from the app also pauses it. Cmd/Ctrl+Z undoes.

**Settings:** Sound, Appearance (Auto / Light / Dark) and Color symbols, which adds a shape to every color for colorblind play.

**Sound:** all sounds are made in the browser, no audio files needed. Pouring is a soft rushing stream with lots of tiny random bubbles, and its pitch rises as the bottle fills. Taps are small glass clinks. A finished bottle gets a cork "thup" and a glass chime. Everything plays through a light room reverb. To use real recordings instead, put them in `sounds/` and list them in `SAMPLES` near the top of the Sound section in `game.js` (`pour`, `clink`, `cork`). Any listed file replaces its built-in sound.

**Saving:** progress saves after every pour and whenever you switch away or close the game, so reopening picks up exactly where you left off.

Plain HTML, CSS and JavaScript. It needs no build step and no dependencies.

## Levels
| Level | Colors | Bottles |
|---|---|---|
| 1 | 3 | 5 |
| 2 | 4 | 6 |
| 3–4 | 5 | 7 |
| 5–8 | 6 | 8 |
| then +1 color every 4 levels, up to 12 colors (14 bottles) from level 29 |

Levels are generated from the level number, so level 7 is always the same puzzle. The generator shuffles the colors and keeps only layouts that a built-in solver can finish, so every level can be solved. The same solver powers the hint button.

## Tuning (top of `game.js`)
| Setting | What it does |
|---|---|
| `CAP` | Layers per bottle |
| `UNDOS` | Undos per level |
| `ADD_BOTTLES` | Extra empty bottles per level |
| `HINT_SHOW`, `HINT_REST` | How long a hint shows, and the wait before the next one |
| `COLORS` | Liquid colors, in the order levels introduce them |
| `levelSpec()` | Colors, empty bottles and mystery layers for each level |

## Install it as an app
Pour is a Progressive Web App, set up the same way as Sandfall: install it from the browser's menu or the **Install app** button in the main menu (on iPhone it shows the Add to Home Screen steps).

- `manifest.webmanifest`: the app's name, icons and colors.
- `sw.js`: the service worker that caches the game for offline play.
- `pwa.js`: registers the service worker and shows the install button.
- `vercel.json`: makes browsers always check for a new `sw.js`.
- **When releasing a change:** raise the `?v=` number on `game.js`, `style.css` and `pwa.js` in `index.html` and in the file list in `sw.js`.
- Icons are in `icons/` (`icon.svg` is the source; the PNGs are rendered from it).

## Run locally
Run `npx serve .` (or `python3 -m http.server`) from this folder and open the address it prints. The service worker also runs on localhost, so after editing a file, reload twice (or clear it in DevTools → Application) to see the change.

## Deploy to Vercel
Run `npx vercel --prod` from this folder, or import the repo at vercel.com/new with the "Other" preset and no build command.
