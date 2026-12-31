# Magenta Line

A top-down squad shooter for the browser, set in a retrowave war over the airwaves. You lead a small squad of named troopers through a campaign, or fight over radio towers, uplinks and master tapes against bots and friends.

![A bus and a squad trade fire outside the Dead Mall](docs/battle.png)

This is an original game. Its world, factions, maps, weapons, characters, models, sound and music were made for it. It takes genre ideas from squad shooters, large-scale vehicle battlers, transforming-mech strategy games, logistics war games and artillery comedies, and copies no content from any of them.

## Play

```
npm install
npm start
```

Open the address it prints. Friends on the same network open the second address. There is no build step and nothing is stored on the server.

Solo play needs no server features, so `public/` also works on any static host. A static copy can still join online rooms: put the address of a running server into Play online.

| | Mouse and keyboard | Touch | Gamepad |
|---|---|---|---|
| Move | W A S D | left half of the screen | left stick |
| Aim, fire | mouse, left button | right half, push further to fire | right stick, right trigger |
| Sprint | Shift | push the stick to its edge | right bumper |
| Throw or second weapon | right button | Throw | left trigger |
| Gadget, fold a Strutter | Space | gadget button | left bumper |
| Get in, plant, pull | E | button appears | A |
| Squad hold or follow, attack | Q, F | Hold here, Kit bag | B, d-pad up |
| Build, call in, units | B, V, T | Kit bag | d-pad |
| Swap trooper, seat, reload | X, C, R | Swap, Seat | Y, none, X |

Settings has a classic mouse scheme as well: left walks, right fires, both throw.

## What is in it

- **Operations**: eight missions with a platoon that remembers. Survivors are promoted, the fallen go on a shelf of tapes and stay there. Saved in the browser.
- **Signal War**: hold relay towers. **Breach**: attack or defend uplinks sector by sector. **Tape Run**: steal the other side's master tape. **Skirmish**: first to 200 kills. **Long Wave**: a longer war where towers pay for units you order from headquarters, supply buses feed the towers, and it ends when an HQ falls.
- Five battle maps, eight mission maps, all destructible: props break, explosions dig craters, rock can be opened.
- Seven kits, eight vehicles and emplacements (including the Strutter, a walker that folds up and flies), building with scrap, call-ins, and party crates with things like a disco ball that rolls.
- Bots at four skill levels that capture, crew vehicles, repair, heal, plant, defend and lead squads.
- Squad radio in English, Spanish, Portuguese, French, German, Italian or Japanese, with the English underneath.

## How it is put together

| Path | What it does |
|---|---|
| `public/js/shared/` | The whole simulation at 30 ticks a second, with no browser or Node code in it. `defs.js` has every number worth tuning, `maps.js` the maps and missions, `modes.js` the rules, `bots.js` the AI, `world.js` the rest. |
| `public/js/shared/host.js` | Runs one match and talks to its players. Used by the server, by solo play (in a worker) and by shared-page rooms. |
| `public/js/client/` | Rendering (Three.js), prediction, HUD, menus, input, sound and music. |
| `server.mjs` | Static files and match rooms over WebSocket. `PORT` sets the port, default 8989. |

The server decides everything. Clients send inputs, predict their own trooper or vehicle with the same movement code, and replay unconfirmed inputs when an update arrives.

To add a weapon, add an entry in `defs.js` and give it to a kit. To add a map, add a function in `maps.js` and list it in `MAP_IDS`.

## Tests

```
npm test                 # simulation, maps, modes, hostile input, server with real sockets
npm run test:browser     # plays the page in Chromium; needs Playwright. Rooms on a shared page run against a stand-in
```

## Credits

Three.js 0.186.1 (MIT) in `public/vendor/`. Fonts Archivo, Permanent Marker and VT323, licences in `public/fonts/LICENSES.txt`.
