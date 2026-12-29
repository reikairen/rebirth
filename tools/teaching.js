/** What the walkthrough teaches, and the event that brings each point up. Written by hand. */
export const RULES = {
  'farm-new': ['Farms', 'A farm tile scores the number of tiles in its farm, counting itself. A farm is your own touching tiles of one kind. Food and energy never mix, and neither do two players’ tiles.'],
  'farm-grow': ['Growing a farm', 'Every tile you add scores the whole farm again. Building one farm of five pays 1, 2, 3, 4 and 5: that is 15 points. Five separate farms pay 5.'],
  'farm-join': ['Joining farms', 'One tile can connect two farms. It scores the full size of the joined farm.'],
  blank: ['Blank spaces', 'A plain green space takes either kind of farm. Food also goes on barley, and energy also goes on hills. If a farm’s own spaces and the blanks are all full, it may use the other kind’s spaces.'],
  'settle-open': ['Settlements', 'A walled settlement scores only when all its spaces are full. Until then the houses on each player’s tiles add up as influence.'],
  'settle-finish': ['Settlement prizes', 'Most influence takes the first prize and second place takes the next. Two spaces pay 5 and 3. Three pay 8 and 5. Ireland’s four-space settlement pays 12, 8 and 5.'],
  'settle-tie': ['Ties in a settlement', 'Whoever places the last tile loses every tie. Any other tie goes to the tied player who sits first clockwise from them.'],
  'settle-alone': ['Alone in a settlement', 'If there are fewer players than prizes, the leader also takes the prizes nobody claims.'],
  'settle-one': ['One-space settlements', 'A settlement with a single space scores its houses straight away.'],
  port: ['Ports', 'The +1 is a port. It pays 1 extra point the moment you build there, whatever happens to the settlement later.'],
  offshore: ['Offshore farms', 'The +1 on Ireland’s coast is an offshore farm space. It pays 1 extra point when you build there.'],
  'castle-take': ['Castles', 'The first tile beside an empty castle takes it. Each castle you hold at the end of the game is worth 5 points.'],
  'castle-steal': ['Taking a castle', 'A castle moves as soon as someone else has more tiles beside it than its owner. It can change hands many times.'],
  'castle-farms': ['Level at a castle', 'When the tiles beside a castle are level, the player with more farms among them takes it. Settlements count as tiles, but they lose this tie.'],
  'castle-keep': ['When everything is level', 'If tiles and farms are both level, or you are level on tiles with fewer farms, the castle stays where it is.'],
  'castle-lock': ['Locked castles', 'The lock is a help from this table, not a rule. It appears when the empty spaces beside a castle can no longer change its owner.'],
  cathedral: ['Cathedrals', 'The first time you build beside a cathedral you draw a secret mission. It scores at the end if you have the most of what it asks. A tie for most still pays. Having none never does.'],
  'cathedral-again': ['A second visit', 'Each cathedral gives you one card, however many tiles you place beside it.'],
  'bonus-card': ['Cathedral Bonus', 'Seven of the 32 cards simply pay 3 points. The other 25 pay 5, but only if you meet their condition.'],
  border: ['The border', 'Five spaces touch England. One mission counts them. The castle on the border is not one of them.'],
  'public-first': ['Public missions', 'Eight missions lie face up in Ireland. They are checked right after your tile scores. The first player to complete one takes the higher value.'],
  'public-later': ['Second to a mission', 'Everyone else can still complete the same mission once, for the lower value.'],
  'tower-second': ['The second-tile tower', 'You turn over one of your four set-aside tiles at random and place it at once. It scores like any other tile. You can do this only once a turn.'],
  'bonus-tile': ['A second tile', 'The second tile scores in full. It can take castles, finish missions and use other towers.'],
  'second-wasted': ['Two of them in one turn', 'If the second tile touches another second-tile tower, that tower does nothing and is used up for you.'],
  'tower-score3': ['The +3 towers', 'Each pays 3 points the first time you build beside it. Every tower works once for each player, so nobody can take it away from you.'],
  'tower-thirteen': ['The 13-point towers', 'There are three. Once you have a tile beside each of them, you score 13. Beside one or two they pay nothing.'],
  'tower-double': ['The ×2 towers', 'There are two. Once you have a tile beside both, you place your ×2 marker on a public mission you have not completed.'],
  mark: ['The ×2 marker', 'The marked mission pays you double when you complete it with a later tile. The marker cannot move, and it never doubles a mission already scored.'],
  'tower-draw3': ['The draw-3 towers', 'At the end of this turn you draw three tiles. Next turn you use one and shuffle the other two back.'],
  'tower-mission': ['The mission tower', 'You draw one of the four public missions that were left out. It is yours alone and pays its higher value at the end if you have met it.'],
};

/** Said when the rule never comes up in the recorded game. */
export const SPARE = {
  fallback: ['When a farm has nowhere to go', 'If every space of a farm’s own kind and every blank is full, that farm may go on the other kind’s spaces. This is rare.'],
  tie: { scotland: ['A tied game', 'If the leaders are level, the one who holds Edinburgh Castle wins. If none of them does, whoever holds Stirling Castle wins, even from behind.'], ireland: ['A tied game', 'If the leaders are level, the one who holds Blarney Castle wins. If none of them does, the player with the most tiles beside the Hill of Tara wins, even from behind. If that is level too, the win is shared.'] },
};

/** Strategy points, each tied to the kind of reason that decided a move. */
export const STRATEGY = {
  castle: ['Take empty castles early', 'An empty castle costs one tile and is worth 5 at the end. A farm holds it better than a settlement: a single rival farm can take a castle from a lone settlement tile, but needs help against a farm.'],
  steal: ['A stolen castle counts twice', 'You gain 5 and your rival loses 5. With two players that is a swing of 10, more than most farms pay.'],
  guard: ['Lead by two', 'A lead of one tile can vanish in a single move, because a rival who draws level with more farms takes the castle. A lead of two is much safer.'],
  growth: ['Feed one big farm', 'The fifth tile of a farm is worth five times the first. Choose a place with room around it and keep coming back.'],
  block: ['The space your rival wants', 'A space that would score a lot for your rival is worth more than its points to you. Taking it costs them that score.'],
  influence: ['Use big tiles where people compete', 'A 3 or 4-house tile usually wins a shared settlement. A 1-house tile is better in a one-space settlement or on a port.'],
  finish: ['Count before you finish', 'The last tile sets off the scoring for everyone and loses ties. Finish a settlement when you win it. Otherwise make your rival do it.'],
  cathedral: ['Visit cathedrals early', 'A mission drawn early can guide the whole game. One drawn late has to be met by what is already on the board.'],
  secret: ['Keep your missions quiet', 'Most missions compare you with the others, and ties pay. Being level is enough, so spend the spare tiles elsewhere.'],
  public: ['Be first', 'The first player gains 2 to 4 points more than everyone after. Work on the missions your farms already fit.'],
  claim: ['One tile, several rewards', 'The best moves score a farm, touch a castle and finish a mission together. Look for spaces that do two jobs.'],
  tower: ['Towers are free extras', 'A tower bonus comes on top of the tile’s own points. Early on, a space beside a tower usually beats one that isn’t.'],
  later: ['Points now or points later', 'The highest score this turn is not always the best move. Castles, missions and a growing farm pay more by the end.'],
};
