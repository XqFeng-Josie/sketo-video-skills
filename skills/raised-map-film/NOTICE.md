# Notices

## Code

`scripts/blend/player.py` is the only file that uses Blender's Python interface. It is licensed under the GNU General Public License, version 3 or later; the text is in `scripts/blend/COPYING.txt`. It runs inside Blender as a program of its own and reads a plain data file.

Everything else was written for Sketo and is under the licence in `LICENSE.md`. `scripts/blend/`, `scripts/chrome.mjs`, `scripts/calm.mjs` and `scripts/sketo-lint/` are unchanged copies of Sketo's shared modules. There are no npm dependencies.

Blender itself is not included. It is free software from the Blender Foundation (GNU GPL), and films made with it belong to whoever makes them.

Techniques used, with no code copied:

- uplift against river erosion with the stream power law, solved from the sea upwards (Braun and Willett, 2013), for invented lands;
- marching squares for cutting card along contour lines;
- the azimuthal equidistant projection, so that distances from the middle of the sheet are true;
- Terrarium encoding of heights in PNG tiles;
- EBU R128 loudness, measured with FFmpeg; WCAG 2 contrast ratio.

## Map data

Nothing is shipped with the skill. It is fetched when a map is built, and its terms apply to the films made with it.

**OpenStreetMap** (peaks, towns, water, roads, trails, ski runs): © OpenStreetMap contributors, available under the Open Database License, https://www.openstreetmap.org/copyright. OpenStreetMap's attribution guideline asks films to name the source where it can be read. The skill prints "Map data © OpenStreetMap contributors" on the sheet and gives the full line, with the link, for the film's description. It is fetched through the Overpass API at overpass-api.de or overpass.private.coffee, one request for each map.

**Heights**: Terrain Tiles, a public dataset on Amazon Web Services started by Mapzen (https://registry.opendata.aws/terrain-tiles/). The skill reads which sources a sheet uses and names them on it. The full lines, from the dataset's own attribution file:

- 3DEP, SRTM and GMTED2010 data courtesy of the U.S. Geological Survey.
- ETOPO1: U.S. National Oceanic and Atmospheric Administration.
- Europe: produced using Copernicus data and information funded by the European Union, EU-DEM layers.
- England: © Environment Agency copyright and/or database right 2015. All rights reserved.
- Austria: © offene Daten Österreichs, Digitales Geländemodell (DGM) Österreich.
- Norway: © Kartverket.
- New Zealand: Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved).
- Australia: © Commonwealth of Australia (Geoscience Australia) 2017.
- Canada: contains information licensed under the Open Government Licence, Canada.
- Mexico: INEGI, Continental relief, 2016.
- Arctic: ArcticDEM, created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691 and 1542736.

## Fonts (SIL Open Font License 1.1)

The fonts in `assets/fonts/` are subsets in WOFF2 format. Each licence file sits beside them.

| File | Font | Licence file |
|---|---|---|
| Archivo.woff2 | Archivo, The Archivo Project Authors | OFL-Archivo.txt |
| BodoniModa.woff2, BodoniModa-Italic.woff2 | Bodoni Moda, The Bodoni Moda Project Authors | OFL-BodoniModa.txt |
| BricolageGrotesque.woff2 | Bricolage Grotesque, The Bricolage Grotesque Project Authors | OFL-BricolageGrotesque.txt |
| Caprasimo.woff2 | Caprasimo, The Caprasimo Project Authors | OFL-Caprasimo.txt |
| EBGaramond.woff2, EBGaramond-Italic.woff2 | EB Garamond, The EB Garamond Project Authors | OFL-EBGaramond.txt |
| Figtree.woff2 | Figtree, The Figtree Project Authors | OFL-Figtree.txt |
| Geist.woff2 | Geist, The Geist Project Authors | OFL-Geist.txt |
| InstrumentSans.woff2 | Instrument Sans, The Instrument Sans Project Authors | OFL-InstrumentSans.txt |
| InstrumentSerif.woff2, InstrumentSerif-Italic.woff2 | Instrument Serif, The Instrument Serif Project Authors | OFL-InstrumentSerif.txt |
| Newsreader.woff2, Newsreader-Italic.woff2 | Newsreader, The Newsreader Project Authors | OFL-Newsreader.txt |

## Sound

No recorded sound is included. The music and every effect are made in code when a film is built.
