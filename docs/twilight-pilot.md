# Twilight visual pilot

This branch introduces an eighth look for Pour, inspired by Cozy Hill's atmospheric design direction. New/default-without-saved-look sessions use Twilight; explicit saved themes are preserved. Appearance still follows Auto/Light/Dark. Twilight's Match theme intentionally reuses the established Winter Berry liquid palette, preserving color separation and existing fixed palette choices. Classic Paper remains available.

## Scope
- Midnight teal / pale mist UI, locally bundled Manrope variable sans-serif (SIL OFL 1.1; no external font dependency for Twilight), mint actions, warm accents, subtle gradients.
- Cached glass reflections, neck and base highlights, and satin shelves in the existing 2D canvas renderer. No new libraries, textures or per-frame reflection effects.
- Existing game rules, state keys, input geometry, hint solver, rewards, native bridge and sound remain unchanged.
- PWA asset versions bumped together.

## Review before merging
- Open Settings → Twilight; compare Dark and Light. Try a fresh browser profile as well as an existing saved theme.
- Check empty/partial/full bottles, mystery layers, color symbols, high contrast, completed corks, undo, hint, and pouring on crowded 14-bottle levels.
- Check menus, large text, keyboard focus, Reduce Motion, landscape, Safari/iPhone safe areas, offline reload and the native shell.
- Run `node --test` and compare screenshots and performance against main. This is a draft visual pilot, not approved release artwork.

## Typography and glass iteration
Manrope Variable is bundled from Google Fonts (SIL OFL 1.1). Twilight uses sentence case, deliberate weights, readable muted text, and less rounded controls. Legacy themes retain uppercase styling. The front glass layer uses fine rim highlights, asymmetric softbox reflections, an elliptical mouth and a transparent polished base. Bottle geometry, cavity, liquid paint, motion, pour stream, slosh and timing are unchanged. The new asset is cached offline (v13). Review contrast, small-screen text, bottle states and native preview before merging.

## Garden Glass comparison
A ninth optional theme uses Twilight's exact bottle geometry and optical glass skin with the original Garden scenery, moss shelves, daisy stoppers, leaf effects and Garden liquid palette. It shares the Manrope interface treatment. Garden and Twilight remain independently selectable; no saved preferences are migrated. Cache v14.

## Garden Glass vines (v15)
An optional `bottleDecoration: 'vine'` attaches a projected climbing stem and small leaves to the cached back and front bottle artwork. The decoration follows the existing silhouette, rotates with the bottle and stays clear of the mouth and the central symbols. Only Garden Glass opts in. No change to glass geometry, liquid paint or pouring behavior.

## Cross-theme visual consistency
- Shared: Manrope type hierarchy, controls, accessibility, interaction and layout rules; the optical-glass renderer and its lighting/quality conventions; cached rendering and unchanged liquid simulation.
- Theme-specific: silhouette parameters where appropriate, glass tint, scene art, shelf and stopper materials, accent palette, and optional cached decorations (such as vines).
- Validate shared changes on Twilight and Garden Glass first, then adopt across the original themes through small theme-specific reviews. Keep existing theme IDs and saves, and verify color separation, small screens, reduced motion, and offline behavior before release.

## Collection modernization preview (v16)
Manrope and refined controls across all looks. Shared optical glass on non-emissive themes, preserving each silhouette, skin colors, trim and scene; neon retains its existing emissive rendering. Both Garden variants remain for comparison. Original pilot branch remains intact. Review visual contrast and all theme details before merging.
