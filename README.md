# Chance Encounter

![Chance Encounter preview](./public/og.png)

Chance Encounter is a Steam game randomizer for those nights when you want to
play something but cannot decide what to start.

Pick the tags you feel like playing, or let the app choose them for you. It
fetches the matching games from Steam and gives every game in the result set a
fair chance of being selected. Your picks are saved in a local journal, so you
can come back later to update their status and add a rating.

## Features

- 429 canonical Steam tags
- Manual tag selection or random selection of 1 to 3 tags
- Live matching-game counts from Steam
- Fair random selection powered by the Web Crypto API
- A dramatic selection animation and full game reveal
- Steam artwork, price, release information, and review summary
- A device-local journal with status tracking and decimal ratings from 0 to 10
- Journal export and import
- Responsive layout with reduced-motion support

## Requirements

- Node.js 22.13 or newer
- npm
- Internet access for live Steam catalogue requests

You do not need a Steam API key or any environment variables.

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

Your journal stays in the current browser. Use the built-in export and import
controls if you want to back it up or move it to another device.

The server route uses public Steam Store endpoints. Steam catalogue results,
regional prices, availability, and endpoint behavior may change over time.

Chance Encounter is not affiliated with Valve or Steam.
