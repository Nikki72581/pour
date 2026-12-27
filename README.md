# Pour

A calm color-sorting puzzle. Pour the colors between glass bottles until each one holds a single color.

Its look (paper tones, Cormorant Garamond, light and dark themes), menu and app setup match our Sandfall and Untangle games.

## How to play
- **Tap a bottle** to pick it up, then **tap another** to pour into it. Liquid only pours onto the same color, or into an empty bottle, and only as much as fits (4 layers per bottle). A wrong tap costs nothing.
- A bottle with 4 layers of one color gets a stopper and is done. Sort every color to finish the level.
- **Mystery levels:** from level 6, every third level hides the layers under the top one (**?**). A hidden layer shows itself once everything above it has been poured off, or when its bottle turns out to be full of one color. From level 15 some levels in between hide some bottles too.
- **Undo** takes back your last pour. Layers you've already uncovered stay uncovered.
- **Bottle** adds one empty bottle.
- **Hint** (lightbulb, top left) marks a pour that leads to a solution. If the level can't be solved from where you are, it says so, so you know to undo or add a bottle.
- **Keyboard:** Tab and the arrow keys move between bottles, Enter picks up and pours, Cmd/Ctrl+Z undoes, Esc opens the menu. Each bottle tells screen readers what's in it.

A short guide runs on the first play. How to Play in the menu starts it again.

## Modes
| Mode | What it is |
|---|---|
| Challenge | The numbered levels, with 5 undos and 1 extra bottle each |
| Zen | The same levels, with unlimited undo and 2 extra bottles |
| Daily | One 7-color puzzle per UTC date, the same for everyone, with 5 undos and 1 bottle. Try as often as you like; it counts once |
| Practice | Easy (4–5 colors), Medium (6–7), Hard (8–9), Expert (10–11) and Extreme (12), with more hidden layers as it gets harder |

Every mode, and each Practice difficulty, keeps its own level and its own level in progress.

**Perfect levels** (Challenge and Practice): finish with no undo, no added bottle and no hint. Each one banks an extra undo for the next level, up to two. Every third perfect in a row also banks an extra bottle. Any other finish ends the run but keeps the extras you haven't used. A level's own undos and bottle are spent first; extras show as **+1** on the buttons.

**My Progress** shows dailies solved, day streaks, the last 14 days, levels finished in each mode and the best run of perfect levels.

## Themes and settings
Classic Paper, Garden, Candy Shop, Woodland Cabin, Winter Frost, Zen Stone and Neon. A theme changes the glass, the shelf, the stopper, the liquid colors, the scenery and what flies up when a level is sorted. Each has a light and a dark version, and you can switch in the middle of a level.

**Settings:** theme, Appearance (Auto / Light / Dark), Text size, Liquid colors, Color symbols, Sound, Haptics and Ambient effects. Liquid colors can follow the theme or stay on one palette; **High Contrast** keeps its colors apart with the common types of color blindness. Color symbols add a shape to every color. Reduce Motion on the device turns off all decoration and leaves the pour itself.

**Sound:** all sounds are made in the browser, no audio files needed. Pouring is a soft rushing stream with lots of tiny random bubbles, and its pitch rises as the bottle fills. Taps are small glass clinks. A finished bottle gets a cork "thup" and a glass chime. Everything plays through a light room reverb. To use real recordings instead, put them in `sounds/` and list them in `SAMPLES` near the top of `sound.js` (`pour`, `clink`, `cork`). Any listed file replaces its built-in sound.

**Saving:** progress saves after every pour and whenever you switch away or close the game, so reopening picks up exactly where you left off. Saves are in the browser under `pour.`; Challenge uses the same keys as the first versions of the game, so old progress carries on.

**The new address:** players on the old address (pour-alpha-blond.vercel.app) are taken to pour.cozyhillgames.com with their progress. `move-home.js` does this before the game starts, and never replaces further progress with less. The old saves stay where they are as a backup, and copies installed on a home screen are left alone.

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

## Files and tuning
| File | What to change there |
|---|---|
| `more-games.js`, `more-games.css` | The small picture of a sibling game beside the progress bar, the line that sometimes shows on a finished level's card (its wording and how often), and the menu's link to cozyhillgames.com. The same in all five games |
| `puzzle.js` | `levelSpec()` for the numbered levels, `PRACTICE` for each difficulty, `DAILY_COLORS`, `CAP` (layers per bottle), and the solver |
| `rewards.js` | `UNDOS` and `BOTTLES` per level, how many extras can be banked, and how long a run of perfects earns a bottle |
| `themes.js` | Every theme's colors and bottle shape, and the liquid palettes |
| `art.js` | Drawing of the bottles, liquid, shelves and stoppers |
| `board.js` | Bottle sizes, rows and pour speed |
| `effects.js` | Drifting motes and the three strengths of celebration |
| `sound.js` | All the sounds |
| `game.js` | Play, modes, saving, menu and settings. `ZEN_BOTTLES`, `HINT_SHOW` and `HINT_REST` are at the top |
| `move-home.js` | The move from the old address: addresses, and how two saves are merged |
| `style.css` | Pour's own styles |
| `shared.css`, `shared.js` | Shared with the other games: menus, theme scenery, streaks and haptics. Keep them the same in each |

## Tests
Run `node --test` (no install needed, a few seconds). It checks that the levels haven't changed, that levels 1–150, a year of dailies and every practice difficulty can be finished by following the hints, that rewards add up, that moving to the new address never loses progress, and that the colors stay easy to tell apart.

Changing `rng`, `build` or `solve` in `puzzle.js` changes the puzzles for levels people are already on. The first test fails if that happens.

## Install it as an app
Pour is a Progressive Web App, set up the same way as Sandfall: install it from the browser's menu or the **Install app** button in the main menu (on iPhone it shows the Add to Home Screen steps).

- `manifest.webmanifest`: the app's name, icons and colors.
- `sw.js`: the service worker that caches the game for offline play.
- `pwa.js`: registers the service worker and shows the install button.
- `vercel.json`: makes browsers always check for a new `sw.js`.
- **When releasing a change:** raise the `?v=` number on every script and stylesheet in `index.html` and in the file list in `sw.js`, and raise `VERSION` in `sw.js`. Add any new file to that list.
- Icons are in `icons/` (`icon.svg` is the source; the PNGs are rendered from it).

## Run locally
Run `npx serve .` (or `python3 -m http.server`) from this folder and open the address it prints. The service worker also runs on localhost, so after editing a file, reload twice (or clear it in DevTools → Application) to see the change.

## Deploy to Vercel
Run `npx vercel --prod` from this folder, or import the repo at vercel.com/new with the "Other" preset and no build command.

### Garden graphics preview

Garden uses four original, optimized transparent WebP assets in `assets/garden/`:
a 1600×180 moss and walnut shelf, a 400×600 botanical sprig, a 540×630 daisy
cork and a 540×360 neck vine. The last two are 3D renders, made with the Blender
scripts in `docs/art/`. Both appearances
share these assets and use separate lighting and UI colors. The glass, liquid,
pours, shadows and rim remain dynamic canvas layers. The shelf, cork and vine
are drawn into the existing cached pictures after decoding, with a
procedural fallback. Asset paths are relative for the Capacitor build and
included in the web service worker's offline cache.

Woodland Cabin works the same way, with four assets in `assets/cabin/`: a
walnut shelf, a twine neck wrap and an acorn stopper, rendered with
`docs/art/cabin.py`, and a maple leaf shadow for the wall, made with
`docs/art/leaf-shadow.py`. Winter Frost has six in `assets/winter/`: an ice
shelf, a crystal stopper and the snow on the rim (`docs/art/winter.py`), and the
frost on the glass and the wall's snowflakes (`docs/art/frost.py`). Zen Stone has
seven in `assets/zen/`: a sand shelf, the raked circles laid over it at each
bottle, end pebbles, a pebble stopper, and a stoneware collar and foot
(`docs/art/zen.py`), plus a bamboo shadow (`docs/art/bamboo-shadow.py`). Classic
Paper has three in `assets/classic/`: a linen shelf, dyed darker by `art.js` in
dark mode, and a cork (`docs/art/paper.py`), plus a repeating paper texture
(`docs/art/paper-texture.py`). Candy Shop has three in `assets/candy/`: an iced
biscuit shelf, a rainbow lollipop and a candy twist (`docs/art/candy.py`). Its
rainbows are plain CSS. Neon has four in
`assets/neon/`: a graphite shelf with a strip of light and an orb stopper
(`docs/art/neon.py`), and the tubes on its wall (`docs/art/neon-tubes.py`). The lit
tube around each bottle is drawn by `art.js`. Twilight has five in
`assets/twilight/`: a stone shelf and the dunes at dusk and at night
(`docs/art/twilight.py`), and the aurora and stars (`docs/art/aurora.py`). It shares
Classic Paper's cork. A theme's pictures load when it is chosen, or when
the theme list opens. To add another theme's pictures, list them in `FILES` in
`art.js` and in the offline list in `sw.js`.

The former Garden Glass theme ID maps to Garden, so saved theme selections
and the Garden palette continue to work. Puzzle generation, game rules and save
formats are unchanged. Review both appearances at phone and tablet sizes,
including in-progress pours, mystery layers, color symbols and completed bottles,
before merging.
