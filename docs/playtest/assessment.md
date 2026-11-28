# Final product assessment

This rests on what the four simulated people actually did in the UI ([sessions.md](sessions.md)), the numbers measured by the harness, and the confirmed findings ([issues.md](issues.md)).

The scores and quotes below are structured judgements from simulated personas. They are not user research: real people must confirm them (see question 15).

## Answers

1. **Is it ready to support an actual Mausritter campaign?**
   Yes, for a table that wants it. Four sessions of continuity worked across restarts: characters, map, site, factions, purse, recaps. No data was lost after the fixes, and permissions held under direct API probing. The two bugs that would have hurt a real session (PT-001 losing prep text, PT-002 blocking every player) are fixed.

2. **Can a complete beginner use it comfortably?**
   Mostly.
   - Emma joined from an invite on her phone in 5 steps and made a mouse in 3.
   - She found the rules (the sheet spells out Strength; the rules search works), found the shared rumours and the location map, and bought bread.
   - Gaps remain:
     - **Conditions:** SRD condition cards have no text (Q-R1). Custom ones now can (PT-012).
     - **What to do next:** the app doesn't suggest it; the GM still does that.

3. **Can an experienced player use it efficiently?**
   Yes. Robin joined late and caught up from the campaign page and the map. Saves, pings, tokens, torches, purse and bank each took 1–4 interactions. He would still keep combat in his head and use the sheet for bookkeeping.

4. **Does it meaningfully reduce GM preparation time?**
   For generated content, a lot: map, settlement, site and treasure took a handful of clicks each. For a written adventure, less: about 150 interactions to type in 9 areas, 5 creatures, 3 factions and two tables, though no more than a GM's own notes. PT-001 made this worse during the playtest and is fixed.

5. **Does it reduce bookkeeping during sessions?**
   Yes, for everything numeric:
   - clock and Watches;
   - weather, encounter checks and reactions;
   - the damage cascade with server saves;
   - usage dots;
   - the purse ledger;
   - XP edits (12 interactions for 3 sheets);
   - faction rolls (6 for 3 factions).

   The GM still has to remember things the log announces but nobody acts on (poor-weather saves, PT-014). A failed save now offers its condition (PT-007).

6. **Are regional maps and local sites sufficiently connected?**
   Yes for the GM: hex → site → location map is one link each, and back. Players reach a place through Places. Missing: a link from the player's hex panel to the shared location map of a site on that hex. The places list works but is one step removed.

7. **Does faction management create a living-world experience?**
   Partly. The SRD faction turn is fast and correct, help and interference are one click, and the log records it all. But a faction is resources, goals and a notes box. Nothing ties it to places, NPCs or rivals, and "what changed since last session" means reading the log. Alex kept consequences in notes (PT-018).

8. **Does it support continuity across sessions?**
   Yes: saved sign-ins, persistent state, recaps per session and the campaign log. The recap is mechanical unless the GM edits the draft; prompting for one narrative line at "End session" would help.

9. **What feels unnecessary or overengineered?**
   Nothing got in the way. The fogged-copy design for location maps is heavy machinery, but it's the only way fog really hides things, and it costs the GM nothing. Pings went unused by most of the table outside the shared screen.

10. **Which important workflows are still missing?**
    - poor-weather saves prompted (PT-014);
    - custom spells (PT-005);
    - faction links and "what changed" (PT-018);
    - items in banks (PT-020);
    - a persistent GM navigation bar (PT-015);
    - "prepared" versus "in play" creatures (PT-016).

11. **What is frustrating?**
    - Before the fixes: the card modal (blocked everyone), lost room notes, and no item hand-over.
    - Still: switching GM tools through the campaign page (about 2 page loads per GM flow), and typing a written adventure into many small forms.

12. **Where are physical tools still better?**
    - The adventure's own illustrated map on the table, if it isn't a player-safe version. The GM must use fog, and the fog grid is coarse.
    - Combat round order and positioning, which stay theatre-of-the-mind. That's fine for Mausritter.
    - Condition cards with their text (until Q-R1 is resolved).

13. **What are the most valuable next improvements?**
    See the backlog below. The top three: prompt poor-weather saves, a persistent GM navigation bar, and faction "what changed" with links to hexes.

14. **Would each participant keep using it?** See the scores below. In short:
    - **Alex:** yes, for the clock, log, purse and maps.
    - **Emma:** yes, if her GM keeps the condition notes filled in.
    - **Daniel:** yes, now that weapons roll from the sheet.
    - **Robin:** yes, as long as it never forces a menu on a creative move.

15. **What must real playtesters validate?**
    - **Phones:** real drag and touch on the inventory, location map and tokens (the playtest used an emulated phone).
    - **Pacing at the table:** how often the GM looks at the screen instead of the players.
    - **Naming:** whether beginners understand terms like Watch, usage and grit without the GM.
    - **Hosted realtime** (Upstash) with five people on Vercel.
    - **Fog:** whether a 32-column fog grid is fine enough for real site maps.
    - **Reading:** recaps, and whether players read them.

## Persona scores (simulated, 1–10)

| Area                  | Alex (GM) | Emma (beginner) | Daniel (D&D) | Robin (OSR) | Why                                                                                           |
| --------------------- | :-------: | :-------------: | :----------: | :---------: | --------------------------------------------------------------------------------------------- |
| Onboarding            |     8     |        7        |      8       |      8      | Invite → account → join is short; no in-app guide for first-timers                            |
| Character creation    |     8     |        8        |      7       |      9      | One page with sensible defaults; Daniel wanted to pick more up front                          |
| Character management  |     8     |        7        |      8       |      8      | Inline edits, rests, damage cascade; SRD conditions lack text                                 |
| Inventory             |     7     |        6        |      8       |      7      | Slots match the paper sheet; hand-over now exists; phone dragging untested by real hands      |
| Rules clarity         |     7     |        6        |      7       |      8      | Rules search, saves explained, "attacks always hit" now shown; condition cards missing        |
| Campaign preparation  |     7     |        —        |      —       |      —      | Generation is great; typing a written module is long                                          |
| World generation      |     9     |        —        |      —       |      8      | SRD tables give coherent, usable content                                                      |
| Regional map          |     8     |        7        |      7       |      8      | Clear fog of war and travel; party and tokens animate                                         |
| Local site management |     7     |        7        |      7       |      8      | Location map, pins, fog and tokens work; fog grid is coarse; no player-side link from the hex |
| Faction management    |     6     |        —        |      —       |      7      | Correct SRD turn, but no links or "what changed" view                                         |
| Multiplayer           |     8     |        7        |      8       |      8      | Live updates, conflict message, two tabs fine; the card bug cost a session                    |
| Session continuity    |     8     |        7        |      7       |      8      | Recaps, log and persistence; recaps are mechanical                                            |
| GM efficiency         |     7     |        —        |      —       |      —      | Fast actions, but tool switching costs page loads                                             |
| Player experience     |     —     |        7        |      8       |      8      | The sheet does the arithmetic; Emma still leans on the GM                                     |
| Visual design         |     8     |        8        |      7       |      8      | Calm, printed-sheet look; dark theme fine; the phone sheet is long                            |
| Overall enjoyment     |     8     |        7        |      8       |      8      | It helps without taking over                                                                  |

Simulated voices:

- **Alex:** "The clock, the log and the purse are what I'd miss at a real table. Give me a nav bar and a 'what changed' line per faction."
- **Emma:** "I could do things on my own, but I don't know what my curse means unless the GM writes it."
- **Daniel:** "Rolling from the weapon is what I wanted. Attacks always hitting took a minute to get used to."
- **Robin:** "It never stopped me doing something weird, and the bank and purse just work."

## Measured summary

| Workflow                                       | Before                                                         | After                                       |
| ---------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------- |
| Hand an item to another mouse                  | Impossible; workaround 6 interactions + 4 page loads (GM only) | 3 interactions, 0 page loads (player or GM) |
| Roll a weapon's damage                         | 4 interactions + 1 page change (find the roller, type the die) | 2 interactions on the sheet                 |
| Write 3 site rooms                             | Save and wait per room (typing ahead was lost)                 | 6 interactions, typing straight through     |
| Player navigation while a card is on the table | Card reopened on every page load                               | Pops up once                                |
| Learn what a custom condition does             | Impossible                                                     | Opening the condition shows its notes       |

## Prioritized backlog after the playtest

| Priority | Item                                                                       | Issue      | Effort |
| -------- | -------------------------------------------------------------------------- | ---------- | ------ |
| 1        | Prompt poor-weather STR saves after travel (GM checklist or player prompt) | PT-014     | S      |
| 2        | Persistent campaign navigation on every campaign page                      | PT-015     | S      |
| 3        | Factions: link to hexes, plus a "since last session" line                  | PT-018     | S–M    |
| 4        | Narrative line prompt at "End session" (into the recap)                    | Continuity | S      |
| 5        | Custom spell tablets (name, effect, recharge)                              | PT-005     | M      |
| 6        | Player link from a hex to the shared location map of its site              | Map → site | S      |
| 7        | "Prepared / In play" creatures                                             | PT-016     | S      |
| 8        | Items in banks                                                             | PT-020     | S–M    |
| 9        | Recap de-duplication and hex names                                         | PT-017     | XS     |
| 10       | Wants and abilities fields on custom creatures                             | PT-019     | XS     |
