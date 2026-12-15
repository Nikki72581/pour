# Twilight visual pilot

This branch introduces an eighth look for Pour, inspired by Cozy Hill's atmospheric design direction. New/default-without-saved-look sessions use Twilight; explicit saved themes are preserved. Appearance still follows Auto/Light/Dark. Twilight's Match theme intentionally reuses the established Winter Berry liquid palette, preserving color separation and existing fixed palette choices. Classic Paper remains available.

## Scope
- Midnight teal / pale mist UI, locally bundled Inter variable sans-serif (SIL OFL 1.1; no external font dependency for Twilight), mint actions, warm accents, subtle gradients.
- Cached glass reflections, neck and base highlights, and satin shelves in the existing 2D canvas renderer. No new libraries, textures or per-frame reflection effects.
- Existing game rules, state keys, input geometry, hint solver, rewards, native bridge and sound remain unchanged.
- PWA asset versions bumped together.

## Review before merging
- Open Settings → Twilight; compare Dark and Light. Try a fresh browser profile as well as an existing saved theme.
- Check empty/partial/full bottles, mystery layers, color symbols, high contrast, completed corks, undo, hint, and pouring on crowded 14-bottle levels.
- Check menus, large text, keyboard focus, Reduce Motion, landscape, Safari/iPhone safe areas, offline reload and the native shell.
- Run `node --test` and compare screenshots and performance against main. This is a draft visual pilot, not approved release artwork.

## Typography iteration
Inter Variable is bundled in `fonts/` from the upstream [Inter project](https://github.com/rsms/inter), with its OFL license. Relative asset paths and the service worker keep it available offline; the static game is copied into the Capacitor app with the font included. Existing themes retain their typography. Review label wrapping, large text and small-screen menu layouts before merging.
