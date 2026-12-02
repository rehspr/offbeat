# Offbeat design

Offbeat is one persistent stage. The search field sits above the artwork or video. The now-playing dock anchors the bottom center, with the provider dropdown on the left and the EQ popover on the right. On phones the two secondary controls sit below the dock. Selecting a result changes the track and closes the results while preserving the query.

- Midnight #0a0a12, warm white #f8f6f8, and rose #ffd4e3 anchor the UI. Red and blue come from the artwork. System sans serves controls, Barlow Condensed titles, and IBM Plex Mono elapsed time. Lyrics can also use Instrument Serif. [Font notices](public/licenses)
- Glass belongs to controls floating above the visual stage. Use a darker, denser surface for search results and settings. Reduced transparency and increased contrast use solid backgrounds. The search and EQ panels move as a unit and respect reduced motion.
- The artwork uses a slow transform drift. Inside the lyric frame, measured glyphs, rotation bounds, prior layouts and a session seed position complete phrases. The media clock controls cue timing and word emphasis. The dock and official video iframe stay outside the lyric frame.
- Keep provider video fully visible while it plays. Search and EQ results flow inline while the official panel is visible, so they never cover provider controls.

## Featured artwork

[offbeat-stage.webp](public/offbeat-stage.webp) is an original Offbeat backdrop created with built-in image generation. The scene represents the app's artwork mode, with the featured track credited separately in the dock.

> Create a single ultrawide cinematic background photograph for a high-end underground hip-hop music player. No lettering, no logos, no UI, no borders, no people. Still-life photograph of a single large amorphous liquid-metal sculpture like a bent chrome ribbon folded into an irregular concave loop, suspended in the center of a very dark concrete tunnel. Late-night analog music video mood, saturated deep wine red light from far left, hot red thin fluorescent reflections, colder ultramarine-blue light and charcoal toward the right, blue film grain on the background. A clear chrome contour catches bright white highlights and casts soft red light onto a gloss black wet floor. Photoreal physical materials, hard flash and practical lights, visible subtle 35mm grain. Frame from a distance, wide 16:9 composition, the loop entirely visible, centered horizontally at x=52%, vertically at y=47%, occupies about one third of the entire frame width. Keep the top and bottom quiet and dark for overlay controls. Red and midnight blue occupy real parts of space, avoid digital gradients, avoid a symmetrical graphic or a sci-fi portal. No artwork copying and no famous visual reference.
