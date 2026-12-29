# Rebirth (Knizia, Mighty Boards 2024): implementation notes

Extracted from a BoardGameGeek forum export (247 threads, exported 2026-12-29). This is not the rulebook. It is strong on rulings and edge cases and weak on raw component data.

**Checked against the English rulebook (v1.1) and the card pictures on 2026-12-29.** Where the forum export and the rulebook differed, the text below now follows the rulebook and says "rulebook". The maps in `shared/board.js` were transcribed from the board pictures on rulebook pages 2 and 6.

## 0. Instructions for the LLM using this file

1. Read the existing v1 code first. Nothing here assumes how v1 is structured, what it already gets right, or what its data model looks like.
2. Audit v1 rule by rule against sections 2 to 10. For each rule, decide whether v1 matches, differs, or lacks it, then fix it.
3. Decide the open items in section 14 yourself. Each has a recommended default. Where a rule is tagged [U], implement the default behind a named config flag so it can be flipped once the rulebook is checked. Do not stop to ask the user unless you are blocked.
4. Turn section 13 into automated tests. Most cases come straight from rulings in the forum.
5. The board data comes from the rulebook pictures, not from this file. `auditMap` checks it against the published counts. Do not change it on the strength of a forum post.

Confidence tags:
- **[C]** confirmed: rulebook text quoted in a thread, a publisher reply (Harry Apart or Max Kosek of Mighty Boards), or several users agreeing.
- **[L]** likely: one user's unchallenged answer, a review's description, or my inference from numbers in the posts.
- **[U]** unsettled or missing from the export.

`#n` is the thread number in the export.

## 1. What the export does and does not cover

- 101 of the 247 threads came through with no post text (only page furniture), including 34 of the 74 Rules threads. Some long threads are also missing pages.
- I read every Rules, Variants, Strategy, Sessions and Reviews thread in full, plus the gameplay-related General threads. The remaining General, Crowdfunding and News threads (clan naming, Kickstarter, awards, components, theme) were keyword-searched for rules content and had none.

Not in the export at all:
- Hex layout of either map, the type of each space, positions of castles, cathedrals, towers, ports and offshore farms, and which spaces are covered in a 2-player game.
- How the 12 settlement tiles split across house values 1 to 4.
- The full Scotland mission deck (card list and copies of each).
- The full list of the 12 Ireland mission cards and their two point values.
- How Round Tower bonus tiles are assigned to tower spaces at setup.

Rules threads that exported empty. Their titles show where players get confused, so cover these cases deliberately: #78 About ×2 tile; #89 endgame scoring for "occupy the most spaces" missions; #96 and #102 do castles and cathedrals count as occupied; #123 where the clockwise tie-break order starts; #134 unable to place city tiles; #147 four adjacent coastal squares; #149 Ireland "Place a second tile"; #152 mission claims; #153 delaying the scoring of common goals; #163 2-player blocked spaces and objective cards; #165 is a 6-tile farm also 2×3 for "most number of farms"; #178 longest coastline; #180 end-score tie-breaker; #192 Draw 3 Tiles; #193 can I look at the 4 tiles in Ireland; #202 occupy the most spaces adjacent to a castle; #221 can the longest coastline cut across land at Kilberry Castle; #227 Medium Settlements Ownership ruling; #237 Cathedral Bonus points; #238 can the ×2 marker be reused.

## 2. Components and counts

- Players: 2 to 4. No official solo mode (a fan-made one exists, section 11).
- **Tiles per player: 36** [C] (#118). Split 12 food farms, 12 energy farms, 12 settlements [L]. The 12/12 farm split is inferred from players' arithmetic (splits of "3/9" and "1/11", a "twelve cluster", and 42 points at stake for the 9th to 12th farm, #146). Settlements are the remainder.
- Settlement tiles: 3 each of 1, 2, 3 and 4 houses [C] (rulebook page 1, tile picture). Farms: 12 food and 12 energy [C] (same).
- Castle pieces: 14 per player in the first printing and Kickstarter edition, 12 in later printings [C] (#213, publisher).
- Cathedral pieces: 8 per player [L] (one per cathedral space). On Ireland they mark public missions a player has scored (#95, #19).
- One ×2 marker per player, Ireland only [C] (#191, #235).
- Score track on the board with a 100/200/300 indicator per player [C] (#162, #148). Typical finals: Scotland just under 200, Ireland over 200, never seen above 300 (#148).
- Clan board holds the set-aside tiles. Later printings drop it (#148, #162). No gameplay role.
- 8 blank tiles are spares, not used in play [C] (#194, #235).
- Scotland: 21 castle spaces, 15 in play at 2 players [C] (#213, publisher agreed). 8 cathedral spaces [C] (#14). Settlements of 1, 2 or 3 spaces (small, medium, large) [C] (#14). Ports sit on some settlement spaces [C] (#76).
- Ireland: 14 round towers with six bonus types [L] (#19). 12 mission cards [L] (#33). Settlements include 4-space ones [C] (#199). Offshore Farms sit on blank spaces and work like ports [C] (#76).
- Board data sanity hints from the forum, low confidence: an energy space lies next to both Neidpath castle and Edinburgh cathedral (#204); on the map used for solo play (2-player layout) one user counted 9 spaces that can take an energy farm and touch both a castle and a cathedral, and the solo designer confirmed it (#11).

## 3. Setup

1. Pick a side: Scotland (basic) or Ireland (advanced).
2. **2 players:** cover the spaces marked with the 2-player icon [C] (#68, #129, #185). Roughly a quarter of the board (#144). Covered spaces are out of the game for everything: placement, castles, missions [C] (#200). 3 players use the full board and full tile sets [C] (#185).
3. **4 players only:** every player removes the same 9 tiles: 3 food, 3 energy, and one settlement each of 2, 3 and 4 houses [C] (#245, #157, #224). Not random.
4. Each player shuffles their tiles face down. This is the "supply" (#168).
5. Set-aside tiles:
   - Scotland: draw 2, look at them privately, keep them face down. They are never played. The owner may look again at any time [C] (rulebook setup step 8, quoted in #224 and #195). Opponents never see them.
   - Ireland: 4 tiles go face down on the clan board [C] (#118, #224). They can return to play through "Place a second tile" towers.
6. Resulting supply sizes and normal turn counts [C] (#118): Scotland 34 at 2 or 3 players, 25 at 4. Ireland 32 at 2 or 3 players, 23 at 4, plus up to 4 bonus placements.
7. Each player draws 1 tile as their hand [L] (#168).
8. Scotland: shuffle the mission deck face down.
9. Ireland: 8 of the 12 mission cards, chosen at random, are laid face up as public missions. The other 4 are the private deck [L] (#33, #19). Tower bonus tiles are shuffled, placed at random on the 14 tower spaces and flipped face up [C] (rulebook page 6).
10. Start player is random; play runs clockwise [L] (#146).

## 4. Turn structure

Scotland [C] (#224, #14, #4):
1. Place the one tile in your hand on a legal empty space. You must play it (#204).
2. Resolve: farm or settlement scoring, port bonus, castle control, cathedral.
3. Draw 1 tile from your supply. Drawing at the end of the turn is deliberate: you plan during the other players' turns.

The game ends when every player has placed all their supply tiles [C] (#118). Everyone gets the same number of turns.

If a tile has no legal space it cannot be played [L] (#157). With correct setup this should never happen; the thread's cause was a setup error. One review says the game also ends when no legal move exists (#25). It cannot happen here: on both maps, at 2, 3 and 4 players, there are at least as many settlement spaces as settlement tiles, and as many farm spaces (food, energy and blank together) as farm tiles, set-aside tiles included. `createGame` checks this and throws if it ever fails, so there is no discard move.

The hand tile is private [C] (rulebook page 2, setup step 9).

## 5. Placement rules

- A tile may go on any legal empty space anywhere. There is no adjacency requirement [C] (#14).
- Food farm: a food-symbol space or a blank space [C] (#14, #33, #245).
- Energy farm: an energy-symbol space or a blank space [C] (same).
- Settlement tile: a settlement space only [C] (same).
- Exception: when no space of a farm's own type and no blank space is left anywhere, that farm may go on the other farm type's space [C] (rulebook page 2).
- Forgetting that farms may use blank spaces is the most common beginner error (#245, #11, #157). One poster in #157 wrote that a food tile can go on energy spaces; that is true only under the exception above.
- Castle, cathedral and tower spaces never hold tiles.

## 6. Scoring a placement

### Farms [C]
- Score 1 point per tile in the cluster you just created or extended, counting the new tile (rulebook text quoted in #206).
- A cluster is contiguous tiles of one player and one type. Food and energy clusters are separate.
- A lone tile is a cluster of one and scores 1 (#206, rulebook page 3 example).
- Joining two clusters scores the whole merged cluster (follows from the rule).
- Building a chain one tile at a time totals n(n+1)/2: 8 tiles give 36 (#145), 12 give 78.

### Ports and Offshore Farms [C]
- +1 point immediately when you place a tile on such a space, whatever the tile type (#33, #76).
- Once only. Not again when the settlement completes (#212).

### Settlements
- Influence is the total house icons on your tiles in that settlement [C] (#169, #214).
- **1-space settlement:** scores immediately, points equal to the houses on the tile, plus 1 if it is a port [C] (#169, #204).
- **Larger settlements:** scored when the last space is filled [C] (#169). Rank players by influence.

| Size | 1st | 2nd | 3rd | Source |
|---|---|---|---|---|
| Medium, 2 spaces | 5 | 3 | n/a | [C] #204, #244 |
| Large, 3 spaces | 8 | 5 | 0 | [C] #216, #244 |
| 4 spaces, Ireland | 12 | 8 | 5 | [L] #199 |

- Unclaimed places go to the winner. Alone in a medium: 8. Alone in a large: 13 [C] (#204 publisher, #216). In a 4-space settlement with only two players, the winner gets 12 + 5 = 17 and the other gets 8 [C] (#199 citing the rulebook). Alone in a 4-space settlement: 25 [C] (rulebook page 7).
- **Ties** [C] (rulebook quoted in #121): the player who completed the settlement loses all ties. Remaining ties favour players in clockwise order starting from that player. Tied players do not share; they take consecutive places (#216).
- **End of game:** in each incomplete settlement every player scores their own influence there [C] (#214 publisher, #169).
- The English rulebook's page 3 graphic for a large settlement wrongly shows 5 and 3. The correct values are 8 and 5 [C] (#244, publisher).

## 7. Castles

- When you place a tile adjacent to a castle space, check control at once. It is mandatory, not optional [C] (#239, #244).
- Control goes to the player with the most tiles on adjacent spaces. Count tiles, not houses [C] (#122, #210).
- Tie-break 1: more farm tiles (food plus energy) adjacent [C] (#122, #14).
- Tie-break 2: the current holder keeps it. Ties resolve against the active player [C] (#9, #122, #220).
- Only tiles count. Castle pieces, cathedral pieces and their spaces are never "occupied" [C] (#215 publisher, #226).
- The first tile next to an empty castle takes it. One adjacent tile is enough [C] (#14, #138).
- Control can flip repeatedly. Swap the piece each time.
- A tile next to both a castle and a cathedral triggers both [C] (#85). A tile next to two castles would resolve both, though no such space exists on the official maps (#85).
- End of game: 5 points per castle you control [C] (#14, #33).
- No rule covers a player running out of castle pieces [U]. No cap: the pieces are only markers, and the publisher calls 12 each more than enough (#213).

Sufficient algorithm (the placing player is the only one whose count rises):

```
on placement by P adjacent to castle K:
  if K has no holder: holder = P
  else if P != holder:
    (tp, fp) = (tiles of P adjacent to K, farm tiles of P adjacent to K)
    (th, fh) = same for holder
    if tp > th or (tp == th and fp > fh): holder = P
```

UI idea from #9: show a castle as "secured" once no opponent can still overtake the holder given the remaining empty adjacent spaces and what tile types those spaces accept.

## 8. Scotland: cathedrals and mission cards

### Cathedrals [C]
- The first time you place a tile adjacent to a given cathedral, put one of your cathedral pieces there and draw 1 mission card from the top of the deck (#232, #95, #14).
- Once per cathedral per player, so at most 8 cards.
- Pieces stack. Stack order means nothing (#95, #139 publisher). The piece only records that you have drawn for that cathedral.
- If every space around a cathedral fills before you get there, you never draw for it (#14).
- Cards stay hidden and are scored at game end (#14).

### Card values [C]
- **Cathedral Bonus:** a flat 3 points at game end, no condition, not multiplied by cathedrals visited (#139 publisher, #209, #91). The deck holds several copies; one player drew three (#34).
- **Conditional missions:** 5 points each if the condition holds at game end (#33, #47).

### How to evaluate conditions
- "Most" means at least as many as each other player taken individually. Ties count; the cards say so [C] (#231, #126, #91). It does not mean more than half, or more than everyone combined.
- A count of zero does not satisfy a card even if everyone is tied on zero [L] (#214, relaying the game director's AMA; stated for "fully occupy" cards).
- Only tiles count as occupied spaces. Castle and cathedral pieces do not [C] (#208, #219, #209).
- For "most spaces adjacent to X": count tiles of any type. The castle farm tie-break does not apply, and you need not control the castle [C] (#126).
- Covered 2-player spaces are ignored [C] (#200).

### Card types attested in the export (not the full deck)
- Most spaces adjacent to a named cathedral: Dumfries, Perth, Aberdeen (#126, #208, #91).
- Most spaces adjacent to a named castle (#126, #91).
- Longest contiguous coastline. The spaces that count are all those that touch the sea; castles do not (#34, #219). The run follows the shore and does not cut across land [L] (RulesPal, community consensus, no official ruling). In code, two coast spaces are linked only if they are neighbours and one sea position touches both. Castles, cathedrals and covered spaces count as land.
- Most castles (#19).
- Largest farm (#47), and most farms of 3 or more tiles, for each farm type [C] (card pictures). A 6-tile farm is one farm, not two [L] (RulesPal, community consensus).
- Most ports (#204).
- Medium Settlements Presence and Large Settlements Presence: number of settlements of that size where you have at least one tile. Incomplete settlements count [C] (#231, #214 publisher).
- Medium Settlements Ownership: number of medium settlements you fully occupy. Incomplete ones do not count [C] (#214 publisher).
- Small Settlements Ownership: number of small settlements you occupy (#231).
- Most cathedrals visited, and most of the five English border spaces, not counting the castle there [C] (card pictures).

Several castles and cathedrals share a name or have similar names (Invergarry and Inveraray; places with both a castle and a cathedral) (#91). Cards are keyed to space IDs, not display names. The names in `shared/board.js` were checked against overhead photos of both boards (boardgamereview.co.uk).

## 9. Ireland

Same core rules, with these changes: no cathedrals, round towers instead, public missions, 4-space settlements, offshore farms, 4 set-aside tiles.

### Round towers
- Placing a tile adjacent to a tower gives its bonus. Each player may activate each tower once [C] (#167 citing rulebook page 7).
- Bonus tiles, 14 in total. Counts are [L]; the last one is inferred as the remainder.

| Bonus | Towers | Effect |
|---|---|---|
| Place a second tile | 4 | Take one of your face-down clan-board tiles and place it now as an extra placement (#118, #228, #168). |
| Score 3 points | 2 | 3 points immediately, per tower, so up to 6 [C] (#190). |
| 13 points | 3 | Score 13 once, when you have a tile adjacent to all three. Any space around each tower counts [C] (#160, #190). |
| Place your ×2 marker | 2 | A linked pair like the 13s [L] (#160, #14). Put your one ×2 marker on a public mission; you score double when you complete it. It never moves afterwards [C] (#191). |
| Draw 3 tiles | 2 | At end of turn draw 3 instead of 1 and choose one to play next turn [L] (#14, #172; count from the title of #192). |
| Draw a mission | 1 | Draw 1 private mission card. Once only, however many spaces you hold next to it [C] (#167). |

- At most one bonus placement per turn. A second tile cannot grant a third [C] (rulebook page 8, #172, #146). The ability is ignored and the tower is used up for that player: bonuses fire the first time you are adjacent, and that time has passed. Decided 2026-12-29 on the literal wording; no publisher ruling on this case was found.
- The second tile is scored normally and can trigger other tower types, for example a ×2 tower [L] (#172).
- The clan-board tile is drawn at random from those left [C] (rulebook page 8). The owner looks at all four during setup, then shuffles them face down [C] (page 6). Looking again later is probably not allowed [L] (RulesPal, unconfirmed), so the table hides them once that player has placed a first tile.
- ×2 goes only on a public mission you have not completed yet, and doubles it if you complete it later in the game [C] (rulebook page 8). It never doubles a mission that the marker-earning tile itself completed. A second tile on the same turn is a later placement, so if it completes the marked mission, that scores double. Decided 2026-12-29 by joining two publisher rulings reported by RulesPal (missions score when the completing tile goes down; the first tile is scored before the second is drawn). Neither was seen first-hand, and no ruling covers this exact case.

### Turn timing on Ireland
The rulebook lists public missions before round towers in step 2 of the turn. An earlier version of these notes put towers first, on the strength of one user's summary in #172; that was wrong.

1. Place tile.
2. Score the tile and check castles.
3. Check and score public missions.
4. Tower bonuses, including placing the ×2 marker. Bonus placements and bonus draws are deferred to steps 5 and 6.
5. If a second tile was granted, repeat 1 to 4 once. A marker placed after the first tile doubles a mission the second tile completes.
6. Draw (3 if a Draw 3 tower fired, keep 1).

The old order is still available: `irelandTimingOrder: 'towers-first'` together with `x2SameTurn: true`.

### Public missions
- 8 face up. All players can complete them. Claim on your own turn as soon as you meet the condition [L] (#33, #14).
- Each card has two values: a higher one for the first player to complete it and a lower one for later players [L] (#14, #33, #11).
- Every later player scores the lower value, once per card [C] (rulebook page 7).
- Mark completion with a cathedral piece (#95, #19).
- Players sort the cards by trigger type (settlements, food farms, energy farms, towers, castles, ocean), and the cards are colour-coded that way (#32). Use the same grouping to decide which missions to re-check after a placement.

Missions attested in the export:
- Occupy 4 contiguous coastline spaces. One connected group of four on the coast spaces highlighted on the card. Any tile type. Castles do not count [C] (#236, #188). RulesPal words it as one uninterrupted shoreline group (community consensus), so it uses the same shore link as Longest Coastline.
- Occupy contiguous spaces that link 4 castles. One connected group of your tiles touching four different castles. Who controls the castles is irrelevant [C] (#189, #125).
- Occupy 4 spaces adjacent to 1 tower (#146).
- Occupy contiguous spaces that link 4 towers. One of only two 12-point missions (#146). Both are 12/8 [C] (rulebook pages 6 and 7); fan lists that say 12/5 for the towers card are wrong.
- Occupy three small settlements. 6 points for the first player (#11).
- Some missions reward splitting farms into separate clusters (#146); details are [U].

### Private missions
Drawn from the 4 cards left over. They score the higher value at game end [C] (rulebook page 8).

### Missed triggers
Forgotten tower bonuses and public missions are a known problem at the table (#239, #32). A digital version should resolve them automatically.

## 10. Game end and tie-break

Final scoring [C] (#14, #33, #138):
1. Incomplete settlements: each player scores their influence.
2. Castles: 5 points each.
3. Mission cards. On Scotland reveal them now.

Highest total wins.

Tie-break [L]:
- Scotland: the tied player who controls Edinburgh Castle, then Stirling Castle (#11, #211).
- Ireland: tied to Blarney and the Hill of Tara tower. The solo designer describes it as most tiles adjacent to the Hill of Tara tower (#11, #146, #211).
- The holder of the second site wins even if not among those tied for first [C] (rulebook pages 4 and 8). A tie at the Hill of Tara is a shared win.

## 11. Fan-made solo bot ("Rebirth Alone", #11)

Useful if v1 has, or should have, an AI opponent. Endorsed by the publisher but unofficial. The full rules sit in a Google Doc whose link is truncated in the export.

- The bot draws a random tile, then filters candidate spaces through an ordered priority list. Each step narrows the set; a die roll breaks final ties.
- Farm priorities as far as the thread reveals them: (1) next to an unowned castle; (2) next to a cathedral it has not visited; (3) take a castle from the player; then prefer matching-symbol spaces; (6) next to a player's castle that is not yet secured; later, extend the largest cluster it can still extend and score the most points.
- Settlement priorities: first complete a settlement that already holds tiles; new castle or cathedral adjacency ranks ahead of 1-space settlements.
- The bot is assumed to complete all its mission cards. The human loses the points of any card they fail.
- Normal results fall within about 20 points either way.

## 12. Variants and aids worth a toggle

- Castle "secured" indicator (#9).
- Ireland: tower bonuses hidden until a player first builds next to them (#146).
- Ireland: snake turn order for the first two rounds, to offset last-seat disadvantage at 4 players (#146).
- Scotland: draw 3 mission cards and keep 1, or a face-up market of players + 1 cards (#198).
- Two tiles in hand (#87). Most posters think it slows the game.
- Handicap for later seats, e.g. start scores 0/3/6 or 0/2/4/6 (#124).

Heuristics for an AI or hint system, from #204 and #146: splitting a farm cluster is very costly; use early settlement tiles to reach cathedrals; finish a settlement only when you win it or stand alone; high house tiles belong in large settlements, winning by a margin of 0 or 1.

## 13. Test cases

Seating order is A, B, C, D clockwise.

Farms and ports
1. First food farm on the board scores 1 (#206).
2. A food farm added to your chain of 3 scores 4 (#33).
3. A tile joining your clusters of 2 and 3 scores 6 (derived).
4. Eight farms in one cluster, placed one by one, total 36 (#145).
5. A 4-house tile on a 1-space port settlement scores 5 (#204).
6. A port's +1 is not scored again when its settlement completes (#212).

Settlements
7. One player fills a medium settlement with two 1-house tiles: 8 (#204).
8. One player fills a large settlement alone: 13 (#204).
9. Large, 1 house each, placed in order A, B, C: A 8, B 5, C 0 (#216).
10. Large, A 2 houses, B 1, C 1: A 8. If A or C placed last, B gets 5. If B placed last, C gets 5 (#216).
11. Large, influence A 3, B 3, C 1: C gets 0. If A placed last, B 8 and A 5. If B or C placed last, A 8 and B 5 (#199).
12. Large, influence A 2, B 2, C 3: C 8. If B or C placed last, A 5. If A placed last, B 5 (#199).
13. Ireland 4-space, A 2, B 3, A 2, B 1 in that order (4 each, B last): A 17, B 8 (#199).
14. Game end: a player with 3 houses in an incomplete settlement scores 3 (#214).

Castles
15. Blue farm, then red farm: blue keeps the castle (#122).
16. Blue settlement, then red farm: red takes it (#122).
17. Blue farm, red farm, red settlement: red takes it (#122).
18. Blue 1-house settlement, then red 2-house settlement: blue keeps it (#122).
19. A and B each have one settlement tile and one energy farm adjacent, and A reached two tiles first: A keeps it. If A has two settlement tiles and B two farms, B holds it (#210).
20. A cathedral or castle piece on an adjacent space adds nothing to anyone's count (#215).
21. A lone adjacent tile is enough to control a castle (#138).

Scotland missions
22. "Most spaces adjacent to Dumfries cathedral": holder has 2 farms and 1 settlement, rival has 3 farms. 3 to 3 is a tie, so the card scores (#126).
23. Medium Settlements Ownership with nobody fully occupying any medium settlement: the card fails (#214).
24. Presence cards count incomplete settlements; Ownership does not (#214).
25. Cathedral Bonus scores exactly 3 regardless of cathedrals visited (#139).
26. A second tile next to an already-visited cathedral draws no card (#232).
27. In a 2-player game, settlements under covered spaces are ignored by mission cards (#200).

Setup
28. Scotland, 4 players: 36 − 9 − 2 = 25 placements each (#118).
29. Ireland, 4 players: 23 in supply, 4 on the clan board, 23 to 27 placements (#118).

Ireland
30. Adjacent to both Score 3 towers: 6 in total. Adjacent to two of the three 13 towers: nothing yet (#190).
31. A second, third or fourth tile next to the Draw Mission tower gives no further card (#167).
32. A placed ×2 marker cannot be moved (#191).
33. A second tile placed next to another Place a second tile tower does not grant a third placement that turn (#172, #146), and that tower gives that player nothing later.
33a. A ×2 marker does not double a mission completed by the tile that earned it. It does double one completed by the second tile that turn.
34. "Link 4 castles" succeeds when the castles belong to other players (#125).
35. Four coast tiles with gaps between them do not complete "4 contiguous coastline spaces" (#236).

## 14. Open items and recommended defaults

| # | Question | Default | Flag |
|---|---|---|---|
| 1 | Settlement tile distribution by house value | Rulebook: 3 of each value | n/a |
| 2 | Alone in a 4-space settlement | Rulebook: 25 (12 + 8 + 5) | `soloFourSpaceScore` |
| 3 | Unplayable tile | Cannot happen; checked at setup | n/a |
| 4 | Is the hand tile public | Rulebook: hidden from opponents | `openHands` |
| 5 | Does zero satisfy a "most" mission | No, for every card (RulesPal lists this as a publisher ruling) | `zeroSatisfiesMost` |
| 6 | Ireland: clan-board tile for a second placement | Rulebook: random among those remaining | `secondTileChoice` |
| 7 | Ireland: second tile lands next to another second-tile tower | Decided: no bonus, and that tower is used up for the player (`spent`) | `secondTileTowerPolicy` |
| 8 | Ireland: step order for towers, scoring, missions | Decided: missions, then towers (`missions-first`); no ×2 for the tile that earns the marker, but yes for a second tile | `irelandTimingOrder`, `x2SameTurn` |
| 9 | Ireland: ×2 on a mission already scored | Rulebook: not allowed | `x2OnScoredMission` |
| 10 | Ireland: how many players can score one public mission | Rulebook: all; first gets the higher value | `publicMissionMaxScorers` |
| 11 | Ireland: when private missions score | Rulebook: game end (`immediate` pays when met) | `privateMissionTiming` |
| 12 | Ireland: tower bonus layout | Rulebook: random, face up at setup (`fixed` skips the shuffle) | `towerLayout` |
| 13 | Castle piece limit | None, the pieces are only markers | `castlePieceLimit` |
| 14 | Final tie-break when no tied player holds either named castle | Rulebook: shared win. In Ireland the Hill of Tara decides first | `finalTieBreak` |
| 15 | Draw 3 tiles: fate of the two not chosen | Rulebook: back into the supply, reshuffled | n/a |
| 16 | Full mission card lists and values for both maps | Checked against the card pictures | n/a |
