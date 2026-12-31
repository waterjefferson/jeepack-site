# Jeepack website

A plain website: no build step, every file is served as it is.

## On release day

Open `js/config.js` and paste the download link between the quotes of `downloadUrl`.
Do this on the day itself. A link that is in the file earlier can be found by anyone who looks at the page source.

The date is in the same file (`unlock`). If you change it, also change "5 January" in `index.html` and `js/main.js`.

## Look at it on your own PC

Run this in this folder, then open http://localhost:8123

    python -m http.server 8123

Add `?preview=open` to the address to see the page after the unlock, or `?preview=2027-01-03` for another day.

## Where things are

- `js/origins.js`: the Origin texts and the picture captions
- `index.html`: all other text
- `js/scenery.js`: the walk on the first part of the page. `AIR` holds the colours along the way, `height` the shape of the land, `TREES` the trees, `END` how far you walk
- `js/scene.js`: camera angles (`VIEWS`) and sky colours of the rest, things that move
- `js/island.js`: the island itself, block by block
- `js/steps.js`: the way up. `PALETTES` in `js/bits.js` holds the blocks of every step, from the bottom to the top
- `js/features.js`: the live pictures under "Things we made for it". `js/mini.js` draws them. If a browser cannot, it shows `assets/img/f-*.webp`
- `assets/`: logo, font, screenshots, icons, block textures

## Speed

- `SHARP` in `js/scene.js`: the picture gets a little less sharp on its own if a device stays under about 50 frames a second
- `prepare` in the same file gets the island ready while you are still on the walk, so the page does not stop when you scroll there
- The 3D scene stops wherever the page covers it. The list is `covers` in `js/main.js`

## Credits

- 3D: three.js (MIT, licence in `vendor/`)
- Shape of the land: `assets/worldgen.json` holds the terrain settings of Tectonic by Apollo (MIT, licence in `vendor/tectonic-LICENSE.txt`), with Jeepack's own `config/tectonic.json` applied. `js/worldgen.js` does the maths. If the pack changes Tectonic or its config, this file has to be made again.
- Font: Jeepack Small Caps, made from the letters in Minecraft. It is a pixel font: keep every size a multiple of 8px
- Lock on the hidden abilities: `icons/lock.png` from FTB Library. The question mark is Jeepack's own
- Constellations and the boss ghost box: Jeepack's own (Jeetils)
- Block and player textures: Mojang. Not an official Minecraft product.
