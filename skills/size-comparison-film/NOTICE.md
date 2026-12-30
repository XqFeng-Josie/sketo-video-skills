# Notices

## Code

`scripts/blend/player.py` is the only file that uses Blender's Python interface. It is licensed under the GNU General Public License, version 3 or later; the text is in `scripts/blend/COPYING.txt`. It runs inside Blender as a program of its own and reads a plain data file.

Everything else was written for Sketo and is under the licence in `LICENSE.md`. `scripts/blend/`, `scripts/brand.mjs`, `scripts/calm.mjs` and `scripts/sketo-lint/` are unchanged copies of Sketo's shared modules. There are no npm dependencies.

Blender itself is not included. It is free software from the Blender Foundation (GNU GPL), and films made with it belong to whoever makes them.

The idea of comparing sizes in one climbing film is a common one; it came onto our list while looking through the public repository `doorlessai/explainer-video`. No code, model, picture or text was taken from it.

Techniques used, with no code copied: signed distance fields with smooth unions and dual contouring for the round shapes; ear cutting for flat outlines; Catmull-Rom curves; EBU R128 loudness, measured with FFmpeg; WCAG 2 contrast ratio.

## Models

All 35 models in `assets/things/` are ours. Where their sizes come from is in `SOURCES.md`. Falcon 9, Starship, Electron, Soyuz, SLS, Saturn V and the Space Shuttle are names of launch vehicles of their makers and agencies, used only to say what is compared.

## Fonts (SIL Open Font License 1.1)

The fonts in `assets/fonts/` are single weights, some of them cut down to fewer letters. Each licence file sits beside them.

| File | Font | Licence file |
|---|---|---|
| Archivo-Narrow-800.ttf | Archivo, The Archivo Project Authors | OFL-Archivo.txt |
| BigShoulders-800.ttf | Big Shoulders, The Big Shoulders Project Authors | OFL-BigShoulders.txt |
| BricolageGrotesque-800.ttf | Bricolage Grotesque, The Bricolage Grotesque Project Authors | OFL-BricolageGrotesque.txt |
| Caprasimo.ttf | Caprasimo, The Caprasimo Project Authors | OFL-Caprasimo.txt |
| NotoSansSC-800.ttf | Noto Sans SC, The Noto Project Authors | OFL-NotoSansSC.txt |

## Sound

No recorded sound is included. The music and every knock are made in code when a film is built.
