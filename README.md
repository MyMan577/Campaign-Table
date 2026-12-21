# Campaign Table

A tabletop roleplaying companion app laid out like a game table: green felt, card-stock panels and round tokens.
A master switch flips between a DM side and a player side; every section can live on either side, and you can add your own pages and custom trackers.

Tracks combat, party, punishment points, tarot cards, prize wheels, monsters, items, character sheets, dice and rules lookups.
Docs, slides and fillable PDFs share one Documents section, and a player kit covers turns, health, rests, coin and a party journal.
Split screen shows any two sections side by side, and "Another document" puts a second doc, PDF, character sheet or slides beside the one already open.

In a doc or slide, the black d20 button opens a tray that drops dice, checks, weapons, names and boxes in at the cursor, with a legend of what turns into a tap-to-roll link.
Typing `/` there does the same without leaving the keyboard (`/h1`, `/read`, `/perc 15`, `/2d6+3`, `/owlbear`), and `# `, `## ` and `### ` make headings.
`?` lists every keyboard shortcut, including single keys for sections, dice and the next turn when nothing is being typed.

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

## Google Docs and Slides sync

The **G** button on a doc or presentation keeps it in step with Google Docs or Google Slides, both ways, with no Claude needed.
Changes here go up a few seconds after you stop typing; changes made in Google come back within about 30 seconds while the app is open.
If both copies changed since the last sync, nothing is overwritten: the app asks which one to keep.
Each person signs in to Google once (the app only gets the files it makes or that they pick), and the sign-in renews with a tap each hour.
There are two ways to connect, both free:
- **Your Google link (recommended):** `google-relay.gs` is a small Apps Script web app you deploy once in your own Google account (the G sheet walks you through it and copies the script with its key). Its address and key are kept with your Campaign Table account, so every device you sign in on syncs through it with no Google sign-in there, school Chromebooks and Press Play included.
- **This device only:** Google sign-in in the browser (`lib/google.js` holds the client ID). Google blocks it inside Android app web views and on accounts whose admin blocks outside apps.

## What needs Claude

Saving to a Claude account and Claude-hosted file storage only work when the app runs as a Claude artifact.
Everywhere else the campaign is saved in the browser (or in Press Play) on that device, and table sharing uses a direct link between devices (PeerJS), which needs an internet connection.

## Credits

See `CREDITS.txt`.
