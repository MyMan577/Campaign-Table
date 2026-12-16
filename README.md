# Campaign Table

A tabletop roleplaying companion app laid out like a game table: green felt, card-stock panels and round tokens.
A master switch flips between a DM side and a player side; every section can live on either side, and you can add your own pages and custom trackers.

Tracks combat, party, punishment points, tarot cards, prize wheels, monsters, items, character sheets, dice and rules lookups.
Docs, slides and fillable PDFs share one Documents section, and a player kit covers turns, health, rests, coin and a party journal.
Split screen shows any two sections side by side, and "Another document" puts a second doc, PDF, character sheet or slides beside the one already open.

## Use it

- **As an app (PWA):** open the GitHub Pages site and choose *Install app* / *Add to Home screen*. After the first visit it works offline.
- **In Press Play:** it is one of the games in Press Play's Games page (`www/games/campaign/` in Terrifying-Press is a copy of this repo).
- **Locally:** serve the folder (`python3 -m http.server`) and open it. Opening `index.html` straight from disk can't load the `data/` files.

## Files

- `index.html`: the whole app.
- `data/`: the rules, the free 5e rules reference (SRD) and the sealed vault the app loads.
- `lib/`: the libraries it loads when needed (Word, PDF, slides, table sharing), kept here so it works offline.
- `fonts/`: its three fonts (IM Fell English SC, Alegreya, Alegreya Sans), also kept here for offline use.
- `manifest.json`, `sw.js`, `icons/`: what makes it installable. Bump `CACHE_NAME` in `sw.js` whenever a file changes.
- `parse.js`, `pdf2html.js`: stand-alone copies of the character-sheet and PDF readers that are built into `index.html`.

## What needs Claude

Saving to a Claude account and Claude-hosted file storage only work when the app runs as a Claude artifact.
Everywhere else the campaign is saved in the browser (or in Press Play) on that device, and table sharing uses a direct link between devices (PeerJS), which needs an internet connection.

## Credits

See `CREDITS.txt`.
