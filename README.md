# Abracaduel

A real-time spell-dueling game played with your hands: sign an ASL letter to pick an element, draw a shape in the
air to cast, and fight bots or other players online. Uses your webcam; video never leaves your device.

![Signing a letter, then drawing its spell](docs/duel.gif)

**Play:** [abracaduel.com](https://abracaduel.com) (desktop or phone browser with a webcam)

## How to play

1. **Charge:** sign a letter with one hand: F Fire, I Ice, L Lightning, E Earth, W Water, A Angelic, U Unholy.
2. **Draw:** trace a shape with the other hand's index finger: a line, an H, a circle, or the element's signature.
3. **Throw:** push your hand toward the camera.

Elements counter each other (Water > Fire > Ice > Earth > Lightning > Water; Angelic and Unholy counter each other).
Parry by pushing both hands just before a hit. Sign C and two elements for combos.

**Modes:** a tower of 13 bots, a training dummy, a tutorial, and online play (Casual 1v1 and 2v2, custom rooms).

## Privacy

Camera video and hand tracking run in your browser and never leave your device. See the in-game Privacy page.

## Run it locally

Needs Node 20.

```sh
npm ci --prefix apps/web
npm ci --prefix server
npm run dev --prefix apps/web      # the game, http://localhost:5173
npm run dev --prefix server        # online play
```

Useful: `npm run lint --prefix apps/web`, `npm run sim --prefix apps/web` (bot ladder sim), `npm run build --prefix apps/web`.

## Tech

React, TypeScript and Vite; MediaPipe hand tracking; small neural networks for ASL letters and drawn shapes
(trained in `ml/`); a Node WebSocket server that runs every online fight. Details in [Tech Stack.md](Tech%20Stack.md),
[Recognition.md](Recognition.md) and [Overview.md](Overview.md).

## Layout

- `apps/web`: the game (React app)
- `server`: online play, accounts and matchmaking
- `ml`: training data scripts and models for letters and shapes
- `plans`: design notes and balance history

## Credits

Outside assets used in the game. Thank you to all of them.

**ASL pictures**
- Letter signs (`public/asl`): "Sign language" letter set from [Wikimedia Commons](https://commons.wikimedia.org),
  originally WPClipart, edited by Paul Sherman. Public domain (CC0).
- Number signs (`public/hands`): [Asl_alphabet_gallaudet.svg](https://commons.wikimedia.org/wiki/File:Asl_alphabet_gallaudet.svg)
  on Wikimedia Commons, by Ds13, vectorised by Marnanel. Public domain.

**Background photos** (from [Unsplash](https://unsplash.com), Unsplash License)
- Fire: [volcano eruption](https://unsplash.com/photos/m9dyZivCp2A) by Piermanuele Sberni
- Ice: [snowy mountain range at dusk](https://unsplash.com/photos/-J7uagkHsCg) by Andri Aeschlimann
- Water: [misty cliffs over the ocean](https://unsplash.com/photos/Ung6koUxq8k) by paws and prints
- Earth: [red sandstone rocks](https://unsplash.com/photos/C8HVCiuu8c0) by Quilia
- Lightning: [storm clouds with heavy rain](https://unsplash.com/photos/H9nT7mYrtlM) by Steve Gribble

**Sound effects** (only the sounds that ship in `public/sfx`)
- [Kenney](https://www.kenney.nl) (CC0): Digital Audio, Impact Sounds, Interface Sounds and Sci-Fi Sounds packs.
- [Sonniss](https://sonniss.com) Game Audio GDC Bundle 2024 (royalty-free): BluezoneCorp, Just Sound Effects (Water
  in Motion), Mechanical Wave (Cinematic Feel, Glass, Sound Effects Collection), Orbital Emitter, Rescopic Sound
  (Distinct Whooshes, Parallax), Rogue Waves (Anime Studio), UberDuo (The Wood Stove Audio Prop Set).
- [Freesound](https://freesound.org) (all CC0), by sound id: batchku 10461, beskhu 273870, nettimato 350343,
  Valerie-Vivegnis 837694, PhonosUPF 490841, Qvantor 878599 and 878608, LilMati 523760, rafaelzimrp 570853,
  qubodup 817464, kyles 637533, Za-Games 539972, pepingrillin 252092, NearTheAtmoshphere 683179, Planman 208111,
  music_is_wiggly_air 784658, Leszek_Szary 171672, Daleonfire 506313, moto_harmony 200990.
  (Any sound: freesound.org/s/&lt;id&gt;)

**Letter training data**
- ASL-HG: Md. Famidul Islam Pranto, Md. Rifatul Islam, Md. Ali Akbor, Nabonita Ghosh, Md. Rahatun Alam, Sudipto
  Chaki, Md Masudul Islam, [Mendeley Data](https://doi.org/10.17632/j4y5w2c8w9.1) (via the Hugging Face mirror
  `juanjodurillo/asl-hg`). CC BY 4.0.
- ASL Static Landmarks v1 (`Siruyy/asl-static-landmarks-v1`, Hugging Face). CC BY 4.0.
- ASLNow fingerspelling (`sid220/asl-now-fingerspelling`, Hugging Face). MIT.

**Software and fonts**
- Hand tracking: [MediaPipe](https://developers.google.com/mediapipe) by Google, with its hand landmarker model.
  Apache 2.0.
- Fonts via [Fontsource](https://fontsource.org): Barlow Condensed, Kavoon, Lilita One, Nunito, Rubik, Pixelify
  Sans, Press Start 2P. SIL Open Font License.
- Built with React, Vite, TypeScript, ws and node-postgres (MIT).

All rights reserved. This code is shared for viewing only; it is not licensed for reuse.
