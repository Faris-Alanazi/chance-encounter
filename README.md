# Chance Encounter

A live Steam game randomizer for indecisive nights.

Choose one to three Steam tags manually—or randomize the tags—fetch the live
matching pool, then select one game with an unbiased Web Crypto draw. Each
encounter is saved in a device-local journal where you can update its status
and add a decimal rating later.

## Features

- 429 canonical Steam tags
- Manual tag selection or random selection of 1–3 tags
- Live matching-game counts from Steam
- Cryptographically fair game selection with rejection sampling
- Animated selection chamber and full game reveal
- Steam artwork, price, release information, and review summary
- Device-local journal with status and 0–10 decimal ratings
- Journal export and import
- Responsive layout with reduced-motion support

## Requirements

- Node.js 22.13 or newer
- npm
- Internet access for live Steam catalogue requests

No Steam API key or environment variables are required.

## Run locally

```bash
git clone https://github.com/Faris-Alanazi/chance-encounter.git
cd chance-encounter
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available commands

```bash
npm run dev       # Start the local development server
npm run build     # Create a production build
npm run lint      # Run static checks
npm test          # Build and run the automated tests
```

## Data and Steam access

Journal entries are stored only in the current browser. Use the built-in export
and import controls to move or back up your history.

The server route uses public Steam Store endpoints. Steam catalogue results,
regional prices, availability, and endpoint behavior may change over time.

Chance Encounter is not affiliated with Valve or Steam.
