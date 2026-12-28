# Notices

## Code

All code in this skill was written for Sketo, except pico.js below. `scripts/chrome.mjs`, `scripts/beat.mjs` and `scripts/synth.mjs` are byte-identical copies of `skills/_shared`, kept in step by `npm run skills:sync-shared`. There are no npm dependencies.

### pico.js (MIT)

`assets/vendor/pico.js` and its face cascade `assets/vendor/facefinder` are from picojs by Nenad Markuš (https://github.com/nenadmarkus/picojs), shipped unmodified under the MIT License (`assets/vendor/LICENSE-pico.txt`). The cascade is the one picojs's own example loads (pico commit c2e81f9).

Techniques used, with no code copied:

- volumetric light scattering as a post-process (Mitchell, GPU Gems 3, chapter 13), for the light shafts;
- a 13-tap downsample and tent upsample bloom pyramid (Jimenez, SIGGRAPH 2014), for the glow;
- interleaved gradient noise (Jimenez, 2014), for tap jitter;
- frequency-tuned saliency (Achanta et al., 2009), for subjects without faces;
- the Orton effect and Petzval lens swirl, as looks;
- Ellis dynamic-programming beat tracking (in `scripts/beat.mjs`);
- EBU R128 loudness, measured with FFmpeg's `ebur128` filter;
- WCAG 2 relative luminance and contrast ratio.

The edit itself (a new photo every quarter second, a 0.5 s life on two tracks, the 0.0243 W-a-frame glide at 1.336x, the crossfade ramps and the tone curve) was measured from a screen recording of a public CapCut tutorial. None of its footage, images or marks are used or shipped.

## Fonts (SIL Open Font License 1.1)

| File | Font | Designer | Licence file |
|---|---|---|---|
| `assets/fonts/InstrumentSerif.woff2` | Instrument Serif | The Instrument Serif Project Authors | `OFL-InstrumentSerif.txt` |
| `assets/fonts/serif-sc-400/` | Noto Serif SC Regular, cut into character chunks (a film loads only the chunks its caption needs) | Adobe, Google | `OFL-NotoSerifCJK.txt` |

## Music

The skill ships no recorded music. Without a song from the user it composes a soft bed in code at render time (`scripts/music.mjs`).
- **Example music.** Some films in `examples/` use Sketo's own recording (`wind-clean`), with permission. It is not part of the skill and is not shipped with it; the example runs passed it as "the user's track". The other examples use the bed the skill composes.

## Photos in the examples

The example photos are from Wikimedia Commons, marked CC0 1.0 (one is public domain), with the licence read from the Commons API on 2026-12-19 to 2026-12-21. Most are Unsplash uploads. They stand in for a user's own photos and are not shipped with the skill. Each example's page on Sketo lists every file with its Commons page. Photos showing brand marks were left out.

| Set | Photos | Photographers |
|---|---|---|
| `summer`: Greece and Italy | 17 | Aidan Meyer, Alan Bicknell, Chris Lawton, Jason Blackeye, Yoosun Won, Megan Soule, Stephanie Krist, Caroline Grondin, Štefan Štefančík, Alessio Lin, Pete Bellis, Nick Karvounis, Milada Vigerova, Tomasz Rynkiewicz, Ricardo Gomez Angel |
| `tokyo`: one night | 16 | Kazuend, Anabel F. Zamora, Redd Angelo, Andre Benz, Alex Knight, Josh Wilburne, Alexandre Chambon, Lan Pham, Alva Pratt, Fancy Crave, Israel Sundseth, Akram Shehadi |
| `hike`: a day in the mountains | 18 | Garrett Sears, Steve Halama, Chad Madden, adrian, Tuce, Matthew Brodeur, Nanda Green, Camilla Bundgaard, Aaron Burden, Lucas Favre, Brooke Cagle, Héctor J. Rivas, Joshua Earle, Heiswayi Nrird, Jingwei Ke, Christopher Jolly, Kalen Emsley |
| `cafe`: a café morning | 14 | Alisa Anton, Kari Shea, Verena Yunita Yapi, Blake Richard Verdoorn, Taylor Franz, Athena Lam, Katerina Pavlickova, Nathan Dumlao, PedanticNarrativeController, Cathryn Lavery, rawpixel.com, Orlova Maria, freestocks.org |
| `dog`: a corgi's day out | 8 | Bernard Spragg (NZ), Huoadg5888, Juliettequoiquilarrive |
