# Offbeat design

Offbeat is one persistent stage. Search appears at the top. The now-playing dock sits at bottom center with a provider dropdown on the left and equalizer on the right. On phones these two secondary controls sit below the dock. Selecting a song closes the results and preserves the query.

- Artwork comes from the selected track. It is shown sharp at center, with a blurred copy filling the surrounding stage. **NEEDED** uses the official [WAKE UP LUCKI release artwork](https://music.apple.com/us/song/1597214228). The empty stage uses a neutral surface.
- Native video fills the viewport. Controls float above the media and timed lyrics use a separate layer, which stays stable while the media plane tilts.
- Pointer 3D and random drift apply a bounded perspective transform to the existing media plane. Reduced motion returns the view to center. The search focus state animates the opacity of the stage scrim and search halo together.
- The typography engine measures lines and varies their composition with a session seed. Media time determines the lyric line and word emphasis. The transport and independently placed glass controls remain accessible.
- The EQ uses an analyser and five real biquad filters. Bypass leaves the settings intact, and the spectrum displays the audio after the filters. Browser reduced transparency increases the opacity of the control surface.
- Midnight #0a0a12, white #f8f6f8, and rose #ffd4e3 anchor the controls. System sans serves UI, Barlow Condensed and Instrument Serif serve lyric display, and IBM Plex Mono serves time and frequency labels. [Font notices](public/licenses)
