# Dice

3D dice for the browser, built to feel like throwing real dice.
Designed for phones in portrait orientation.

The dice roll across a felt table with real physics, bounce off the rim and off each other,
and the result is read from how each die comes to rest. Impact sounds are synthesized on the fly,
and the phone (Android) gives a light vibration on harder hits.

## Features

- **Dice:** d2, d3, d4, d5, d6, d8, d10, d12, d20 and d100 (a pair of d10s), with rounded edges and engraved numbers.
- **Mixed throws:** every tap on a die button adds that die to the table, e.g. `d12 + 2d6`. Up to 10 dice fit on the table.
- **Probability chart:** shows the distribution of the total and marks the rolled result, with the chance of rolling that much or more.
- **Gestures:**
  - swipe across the table to rethrow all dice,
  - tap a die to reroll just that one,
  - press and hold a die to take it off the table.

## Running

There is no build step. Any static file server will do:

```sh
python -m http.server 8765
```

Then open http://localhost:8765/. On GitHub Pages it works directly from a branch, from the repository root.

## Tech

Plain HTML and JavaScript (ES modules), [three.js](https://threejs.org/) for graphics (WebGL2)
and [cannon-es](https://github.com/pmndrs/cannon-es) for physics. The libraries are bundled in `vendor/`.
The dice models, textures and sounds are all generated in code; the project has no image or audio files.

## License

[MIT](LICENSE) © 2026 Jakub W. Adamczyk

The libraries in `vendor/` have their own MIT licenses (the `*.LICENSE` files next to them).
