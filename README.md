# Rebirth

Place farms and settlements, and take the castles beside them.

An unofficial table for Reiner Knizia's Rebirth, for 2 to 4 players, each in their own browser. Empty seats can be computers. Scotland and Ireland are both here. It uses none of the published artwork.

The hex maps are reconstructions. They match the published counts of settlements, castles, cathedrals, towers, ports and the named tie-break sites, including an energy space between Neidpath and Edinburgh Cathedral. They are not tracings of the printed boards. The mix of settlement house values, five 1s, four 2s, two 3s and one 4, is a reconstruction as well.

## Play

```bash
npm install
npm start
```

Open http://localhost:8834 . Host a table and send the link (`/?t=CODE`), or play against the computer.

`npm test` checks the rules and the tables. `npm run smoke` plays a game over WebSockets, including a move sent twice.

Where a forum note and the rulebook disagree, this table follows the rulebook. The open choices and their flags are listed in `rebirth-implementation-notes.md`.

## Seats

A player who has been gone for 20 seconds, or whose decision runs out of time, is played by the computer until they return. Leaving gives the seat to the computer for good. The computer sees only what its seat may see.

Tables are in memory, and a restart ends them. An empty table goes after 10 minutes, and a quiet lobby leaves Zone after 30.

You see your own hand and your own missions. Everyone else's stay hidden until the end. The score, the board and Ireland's public missions are visible the whole time.

## Render

`render.yaml` is one free Node service in Frankfurt with a health check at `/healthz`. Add the repository in Render as a Blueprint. The `game-zone` environment group supplies `GAME_ZONE_URL` and `GAME_ZONE_KEY`. Without both, nothing is sent and the Zone switch stays hidden.

In Zone the game id is `rebirth` and the join path is `/?t={code}`. The service name in the blueprint is `rebirth`. Render may give it a different public address than `https://rebirth.onrender.com`. Until that address exists, the Zone link is only a placeholder.
