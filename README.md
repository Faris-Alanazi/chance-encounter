# Chance Encounter

A live Steam game randomizer for indecisive nights.

Choose one to three of 429 Steam tags, fetch the complete matching pool, and
select one game with an unbiased Web Crypto draw. Each encounter is saved in a
device-local journal where the game name, play status, and decimal rating can
be updated later.

## Run locally

```bash
npm install
npm run dev
```

## Verify

```bash
npm test
```

The app uses public Steam Store endpoints from its server route. No Steam API
key is required. Steam catalogue availability and pricing can vary by region.
