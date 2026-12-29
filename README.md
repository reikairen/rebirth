# Rebirth

Place farms and settlements, and take the castles beside them.

An unofficial table for Reiner Knizia's Rebirth, for 2 to 4 players, each in their own browser. Empty seats can be computers. Scotland and Ireland are both here. It uses none of the published artwork.

The hex maps follow the printed boards, transcribed from the pictures in the rulebook, with the covered spaces for 2 players.

## Play

```bash
npm install
npm start
```

Open http://localhost:8834 . Host a table and send the link (`/?t=CODE`), or play against the computer.

`npm test` checks the rules and the tables. `npm run smoke` plays a game over WebSockets, including a move sent twice.

Where a forum note and the rulebook disagree, this table follows the rulebook. The open choices and their flags are listed in `rebirth-implementation-notes.md`.

## Learn

`/learn.html` has the rules with pictures, 14 short lessons, and one full game on each map with the reason for every move. The lessons and the games run on the real rules code.

The two games are recorded in `public/walkthrough-*.json`. After a rules change, write them again with `node tools/make-walkthrough.js scotland 5004` and `node tools/make-walkthrough.js ireland 5009`. The tests replay both.

## Seats

A player who has been gone for 20 seconds, or whose decision runs out of time, is played by the computer until they return. Leaving gives the seat to the computer for good. The computer sees only what its seat may see.

Tables are in memory, and a restart ends them. An empty table goes after 10 minutes, and a quiet lobby leaves Zone after 30.

You see your own hand and your own missions. Everyone else's stay hidden until the end. The score, the board and Ireland's public missions are visible the whole time.

## Render

`render.yaml` is one free Node service in Frankfurt with a health check at `/healthz`. Add the repository in Render as a Blueprint. The `game-zone` environment group supplies `GAME_ZONE_URL` and `GAME_ZONE_KEY`. Without both, nothing is sent and the Zone switch stays hidden.

In Zone the game id is `rebirth` and the join path is `/?t={code}`. The live service is https://rebirth-zwh1.onrender.com.
