# Restless

A third-person 3D loop game about being exhausted at 2:47 AM and still unable to fall asleep.

![Bedroom at 2:47 AM](proposal/images/01_bedroom_hero.jpg)

## Play

Open `Restless.html` in a browser, or run locally:

```bash
npm install
npm run dev
```

Rebuild the standalone HTML or run tests:

```bash
npm run build:standalone
npm test
```

## Controls

- `W A S D`: move
- `Space` / `E`: interact, hold `Space` to close eyes
- `←` `↓` `↑`: match sleep posture
- `Click`: clear floating thoughts
- `Esc`: pause

## Files

- `Restless.html`: standalone playable build
- `Restless_Proposal.pdf`: 3-page game proposal
- `proposal/`: HTML source, 11 in-engine stills, and `build_pdf.py`
- `src/`: Three.js source, procedural audio, 3D character assets, and room textures
- `test/`: core loop tests

## Credits

- Base character mesh: [MakeHuman](https://static.makehumancommunity.org/assets/assetpacks.html) (CC0 1.0), see `src/assets/actors/CREDITS.md`
- Bedroom poster photos: Wikimedia Commons (CC BY-SA)
