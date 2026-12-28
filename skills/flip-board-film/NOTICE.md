# Notices

Flip-Board Film's own code is Sketo's: the mechanics and timing model, the four sign looks drawn in Canvas 2D, the camera, the synthesised sound and the scripts. No third-party code is bundled.

## Code

- `scripts/chrome.mjs`, `scripts/brand.mjs` and `scripts/sketo-lint/*` are Sketo's shared modules (`skills/_shared`), copied byte-identical. `scripts/server.mjs` is Sketo's own local file server.
- Written for this skill from published descriptions; no code was copied:
  - split-flap mechanics (forward-only drum, a flap carrying the top half of one character and the bottom half of the next, a stepper ramp, a home sensor) from patents US5477630A, US3771242A and US11620925B2 and public descriptions of hobby builds. Scott Bezek's open-source split-flap (Apache-2.0) was studied for its 52-flap module and acceleration ramp; nothing was taken from it;
  - tri-vision prism geometry and its speed profile from US patents 5343645, 6360463, 4753025, 5315776 and 4638580;
  - the drop-plate (fingerboard) indicator from museum descriptions of enamel station signs;
  - the planar camera projection (a yawed plane drawn in vertical strips), Lambert and Blinn-Phong shading on the falling flaps, and the WCAG 2 contrast formula;
  - the sound voices (filtered noise, decaying sines and inharmonic partials for a steel plate), all synthesised in code; no recorded samples.

## Fonts

- **Archivo** by The Archivo Project Authors (Omnibus-Type), SIL Open Font License 1.1 (`assets/fonts/Archivo.ttf`, variable width and weight): flap glyphs, housing lettering, tri-vision faces and enamel plates. Licence: `assets/fonts/OFL-Archivo.txt`.
- **Inter Tight** by The Inter Project Authors (Rasmus Andersson), SIL Open Font License 1.1 (`assets/fonts/InterTight.ttf`): felt letterboard letters and the arrow flap. Licence: `assets/fonts/OFL-InterTight.txt`.

Neither imitates a rail operator's alphabet (Johnston, Rail Alphabet, SBB).

## Names and brands

No real sign maker's or operator's design is reproduced (no Solari, Pragotron, Vestaboard, SBB, British Rail or airline liveries). "Solari board" appears only in the skill description, so that requests using the name find the skill. Every brand, café, event and person in the examples is fictional; real cities appear only as destinations.
