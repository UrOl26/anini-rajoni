# ANI

PWA for a postwoman: a map of each mailbox wall with the family names on it, so finding the right mailbox takes seconds. Interface in Slovenian.

Live: https://urol26.github.io/anini-rajoni/

Specs live in the claude.ai project "PWA Anini Rajoni" (`NAVODILA.md`, `DESIGN.md`, `DECISIONS.md`). The app itself is called **ANI** since 29. 11. 2026; the URL, repository name and stored data keys stay `anini-rajoni` so installed copies and saved data keep working.

## Development

```sh
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Structure

- `src/i18n/sl.js` – all interface text (Slovenian)
- `src/store.js` – data in memory + IndexedDB, backup export/import
- `src/lib/` – layout helpers, forgiving search, camera, Claude API reader
- `src/screens/` – Home, RouteScreen, AddLocation, LayoutScreen, LayoutEditor, Scanner, Settings
- `src/components/` – shared UI (cards, grid, sheets, camera)
- `scan-test/` – standalone test page for cloud name reading
- `aktivacija/` – page that turns an API key into an activation QR code (see below)
- `prevajalnik/` – separate app: photo or screenshot → translation → Word (see below)
- `icons-src/` – SVG sources for the app icons in `public/icons/`

Reading text (names, letters, addresses) uses Claude Haiku via the Claude API, called from the phone. The API key is never in the code; it is stored only in that phone's localStorage.

## Scanner activation (QR code)

Each person gets their own API key (one per person in the Claude Console, named after them).

1. The owner opens https://urol26.github.io/anini-rajoni/aktivacija/, pastes the key (and optionally a name) and taps *Pokaži QR kodo*. The code is drawn on that device; the key is not sent anywhere or saved, except one free check (`GET /v1/models`) that it works. *Zapri in pobriši* or leaving the page wipes it.
2. In the app, a banner *Aktiviraj skener* shows while there is no key, or after the API rejected the saved key. Tapping it opens the in-app QR scanner (`#/activate`). Scanning inside the app matters: on the iPhone a home-screen app does not share storage with Safari.
3. The app checks the key, saves it with the name and shows *Skener je aktiviran – Ana.* An invalid code is refused; without internet the key is saved and checked on the first scan.

QR text format: `anini-rajoni:aktivacija?k=<API key>&n=<name>` (URL-encoded, `n` optional). Typing the key in *Nastavitve* still works as a fallback.

## Prevajalnik (translator)

A second, independent PWA at https://urol26.github.io/anini-rajoni/prevajalnik/ with its own manifest, icon and service worker (`public/prevajalnik/`). Take a photo, upload an image or paste a screenshot (Ctrl/Cmd + V); the text is translated into the chosen language straight away and *Izvozi v Word* makes a `.docx`.

It uses the same Claude API key storage as ANI (`src/lib/cloudReader.js`). In one browser the key is shared; an iPhone home-screen app has its own storage, so the key is entered there once. Images go to the Claude API for translation and are not stored by the app. The Word file is made on the device.

## Import / backup file format

*Nastavitve → Uvozi* accepts this JSON. *Dodaj k obstoječim* merges it: routes are matched by `number`, locations by route + address (ignoring case and č/š/ž); an imported layout only fills a location that has none.

```json
{
  "app": "anini-rajoni",
  "data": {
    "routes": [{ "id": "r1", "number": "3" }],
    "locations": [
      {
        "id": "l1",
        "routeId": "r1",
        "address": "Celovška cesta 12, vhod A",
        "layout": {
          "rows": 3,
          "cols": 4,
          "disabled": { "0-1": true },
          "names": { "0-0": ["Novak"], "0-2": ["Kranjc", "Horvat"] }
        }
      }
    ]
  }
}
```

Cell keys are `"row-col"`, counted from 0 at the top left. `layout` may be `null` (no layout yet). Ids only need to be unique within the file.
