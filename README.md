# StackOrBolt

A classic two player turn-based board game with an ai opponent.
<a href="https://regen-donedev.github.io/StackOrBolt/">Play online</a>

## Game Rules

Move a piece one or two cells forward or sideward
onto an empty cell or opponent's piece.
You can wraparound the board for sideward moves,
but two consecutive sideward moves are not allowed.

<img src="./images/intro1.png" height="200"/>

To conquer opponent material, simply stack your
piece on top of the opponent's and its yours to own (for now).

<img src="./images/intro2.png" height="100"/>

Single stones or stacked pieces are called **"towers"**
which have a configurable stack limit of one to three stones (one by default).
If the max stack size exceeds for a move, all obsolete stones
are removed from the board in a FIFO manner and the opponent's will be  
credited to the player's vault when the vault winning rule is enabled.
All stones for a tower are coupled to it and regarded as one single piece.
When a tower reaches the opposite side of the board,
its vertical movement is reversed (visually indicated by a dot marker).
If that tower reaches the end of the board again, **the safety zone**,
the player has successfully secured it and it will be removed from the board.

<img src="./images/intro3.png" height="200"/>

## Game End

The game ends if a player has conquered all opponent towers
or secured all of his own.

### Configurable winning rules

- The player securing the required number of towers wins (default: 1).
- If enabled, a player wins by reaching the required number of opposing stones in the vault (1–6).
  The default is 0: the vault remains visible at zero and the vault win condition is disabled.

<img src="./images/intro4.png" height="200"/>

## Settings

The Safety Race heuristic is used by the alpha-beta search for every supported
rule combination. The default search depth is 4 and the timeout is 20 seconds.
Existing saved settings are preserved; adjust the sliders or reset to factory
settings to use the new defaults. Save and restart the game after changing rules.

### Safety Race evaluation

- **Leading runner and backup:** estimate how many moves towers need to reach
  home, including the outward and return legs.
- **Blocked and unsafe routes:** penalize blocked landing squares and routes
  exposed to opposing towers, including wraparound moves.
- **Secured towers:** reward progress when more than one tower must return.
- **Board material:** value controlled towers and their stacks.
- **Vault progress:** reward permanently captured opponent stones when the vault
  winning rule is enabled.
- Opponent weights of 2 are balanced; higher values emphasize defense.

Settings use the original native CSS scroll-snap layout. Browsers supporting
CSS scroll buttons and anchor positioning also show native directional buttons.
The game itself uses native HTML, CSS and JavaScript with no external libraries.

### Regression tests

```sh
node tests/race.mjs
node tests/race-generalized.mjs
```

## Game replay

For each move the current game state gets logged to an IndexedDB object store.
You can upload an old game and replay after a specific move.

<img src="./images/intro5.png" height="200"/>

<img src="./images/intro6.png" height="200"/>
