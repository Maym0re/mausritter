# Session reports

All actions went through the real UI in separate browser contexts (`apps/web/playtest/*.spec.ts`). Each phase ran on a freshly started production server with the same database, and each person's sign-in was saved between phases.

"Interactions" counts clicks, typing, picks and navigations a person made; "transitions" counts page loads. Times aren't reported, because automation is much faster than people.

Dice for story decisions were real random rolls, recorded in the evidence log. The app's own rolls (saves, weather, encounters, faction turns) were made by the app.

## Phase 0: GM preparation (Monday 20:00)

- **Starting state:** empty database.
- **Alex's work, all in the UI, 150 interactions over 15 flows:**

| Flow                                                  | Interactions | Transitions |
| ----------------------------------------------------- | -----------: | ----------: |
| Create the campaign                                   |            3 |           1 |
| Description and season                                |            3 |           0 |
| Generate the regional map (seeded)                    |            3 |           2 |
| Rename Thistledown and write its notes                |            5 |           2 |
| Name the garden hex and write GM notes                |            4 |           2 |
| Create the adventure site on the hex                  |            4 |           2 |
| Rewrite the 9 generated rooms into the module's areas |           18 |           0 |
| Write the site's encounter table                      |            7 |           0 |
| Upload the location map, fog it, pin the start        |            5 |           1 |
| Make up 5 creature sheets                             |           42 |           2 |
| 3 factions with resources and goals                   |           35 |           2 |
| Curse table (d6)                                      |           10 |           2 |
| Rumour handout and a secret GM note                   |            9 |           2 |
| Invite link                                           |            2 |           2 |

- **Observations:**
  - Generation is fast and coherent: map, settlement, site and treasure in a handful of clicks. Moving from hex to site to location map is one link each way.
  - Most of the effort is typing a written adventure into the app: rooms, creatures, factions.
  - The custom creature form keeps its values between creatures, which helps for batches. It has no "wants" field (PT-019), and the log repeats the name (PT-009).
  - **PT-001 found here:** saving one room's notes wiped the others' unsaved text, so Alex had to save and wait 9 times.
  - Creatures made during prep appear "in play" at once (PT-016).
  - The hook roll was 3. Alex folded in a missing seed-gatherer from Thistledown.
- **Final state:** the campaign was ready to invite.

## Session 1: onboarding and the first expedition (Wednesday 19:00)

- **Starting state:** prepared campaign; no players.
- **Events:**
  1. Alex starts session 1 before anyone arrives (2 interactions).
  2. Emma opens the invite on her phone, creates an account, joins (5 interactions, 5 transitions) and makes Pudding with the default rolls (3 interactions).
  3. Emma wonders what STR means. The sheet spells it out ("Strength"), and the rules search finds it.
  4. Daniel joins and makes Thorne (8 interactions with sign-up). He looks for an attack button: there are none (PT-008). He adds a home-made "Acorn-cap shield" as light armour; the sheet accepts it (4 interactions).
  5. Alex shares "Rumours at the bakery" (2). Emma finds it under Notes (2).
  6. Emma buys bread: purse Spend 1p with a note, then adds "Fresh bread" (7 interactions).
  7. Alex places the party in Thistledown.
  8. Robin joins late (8 interactions) and catches up from the campaign page and the map.
  9. Alex rolls the weather (Very hot: poor weather) and moves the party one hex. The log says each mouse must make a STR save, but nobody is prompted (PT-014).
  10. The encounter check is "All quiet"; reaction 8 ("Unsure").
  11. Robin's bluff: the narrative roll was 1, so Alex asks for a WIL save from the sheet (5 vs 11, success).
  12. Emma's phone reloads mid-session; everything is there.
  13. Alex ends the session and shares the recap (4 interactions); Daniel reads it.
- **Mechanics:** joining, character creation, notes, purse, inventory, placing the party, weather, travel, encounter check, reaction, saves, recap.
- **Findings:** PT-006 (three "Save" buttons), PT-008, PT-010 (portrait on the phone), PT-014.
- **Final state:** the party is one hex out, in the afternoon, in very hot weather.

## Session 2: the garden and the hut (Saturday 15:00)

- **Starting state:** party at hex 1,-1, after a server restart and saved sign-ins.
- **Events:**
  1. Daniel resumes from the recap and the map (2 interactions).
  2. Poor-weather saves from the sheets: Thorne 12 vs 9 and Pudding 16 vs 10, both failed. Nobody adds Exhausted: there is no prompt for it (PT-007).
  3. Alex moves the party onto the garden hex.
  4. Hex to location map takes 2 clicks. Alex reveals the garden (revealing clears the fog around it) and shares the map.
  5. Emma finds it under Places (3 interactions on the phone), and each player puts their mouse on the map (1–3 interactions).
  6. Robin pings the hut door, and Alex's screen announces "Robin pinged the map". Alex pins and reveals the hut (3).
  7. Robin lights a torch (marks usage).
  8. 2 cultists (d6 roll 2). Alex shows the sugar cultist card to the table.
  9. **PT-002:** after Daniel closed the card, it reopened on his next page, and on every page for every player. This blocked Daniel's damage roll, the curse, Emma reading it, the item hand-over check and a short rest.
  10. A cultist hits Thorne for 6 (d8 roll). Alex applies it from Thorne's sheet with a server-rolled STR save.
  11. Alex rolls the curse table hidden ("Empty dreams"). The step that gives Emma the condition failed, partly on my locator and partly on PT-002.
  12. Pantry treasure (d6: 5 and 3): the bee-sting dagger and a dried petal go to Robin's sheet (5 interactions).
  13. Alex ends the session and shares the recap.
- **Mechanics:** saves, travel, location map, fog, reveal, tokens, pings, light usage, encounter card, damage with STR save, hidden table roll, treasure.
- **Fix during play:** PT-002 was fixed after this session (remember the closed card), with an E2E regression check.
- **Final state:** in the hut's pantry.

## Between sessions (Tuesday)

- Emma reviews the campaign page, the recaps and her mouse on her phone (3 interactions). The recaps answer "what happened last time" mechanically: travel, weather, discoveries. The GM can add narrative by editing the draft; Alex didn't.
- Alex rolls the faction turn in 6 interactions:
  - bee court: d6 5 → 1 progress;
  - Sugar Cult: d6 1 +1 = 2 → no progress;
  - Shiga: d6 4 +1 = 5 → 1 progress.

## Session 3: factions and consequences (the following Thursday, 20:00)

- **Starting state:** the pantry. The cultist card from session 2 is still on the table, so it pops up once for each player, as intended after the fix.
- **Events:**
  1. Alex starts session 3.
  2. Daniel's damage roll is blocked by the one-time pop-up, which the script didn't close: an automation issue, not an app issue.
  3. Alex damages a cultist from the table's creature tracker (3 interactions).
  4. Alex gives Pudding the custom condition "Empty dreams" (5 interactions). Emma opens it: name and slot controls only, no meaning (PT-012).
  5. Robin looks for a way to give the dagger: none (PT-004). Alex's workaround is to remove it and re-add it on Thorne (6 interactions, 4 transitions).
  6. Alex shows Brother Glace and rolls a reaction (5).
  7. The bargain is recorded as a shared note (6).
  8. The mice help the cult (+1) and interfere with the bees (−1). Typing the bee court's notes was lost to the version bump (PT-003).
  9. A swarm smothers Pudding for 8 (d10). HP 2 goes to STR damage, then a server-rolled save; she survives. Emma sees the result on her sheet.
  10. Alex advances two Watches of rest and the day turns.
  11. Alex ends the session and shares the recap.
- **Mechanics:** creature damage, custom conditions, workaround transfer, reaction, faction help and interference, damage cascade, time.
- **Findings:** PT-003, PT-004 confirmed, PT-012, PT-018 (factions hold no links to places or NPCs).
- **Final state:** the rafters cleared, the queen next; day 2.

## Session 4: resolution and continuation (the following Sunday, 17:00)

- **Starting state:** day 2, after the second restart.
- **Events:**
  1. Alex starts session 4. The GM log does contain the faction rolls (PT-011 is not a bug).
  2. Emma reads her curse: still no meaning (PT-012).
  3. Robin still can't give an item (PT-004).
  4. The queen stings Pudding for 7 (d12). STR damage plus a save; Pudding survives, so the replacement-mouse flow wasn't needed.
  5. Daniel rolls damage at the queen from the campaign page (4 interactions).
  6. Alex resolves the factions: the cult is helped again and its notes updated.
  7. Robin records the idol sale (+600p) and gives 200p each to Thorne and Pudding (13 interactions).
  8. Alex awards 200 treasure XP on three sheets by clicking the XP number (12 interactions, 6 transitions).
  9. Daniel spends 50p on the community (+5 XP, 4 interactions).
  10. Alex walks the party home (2 hexes, 4 interactions).
  11. Robin banks 150p in Thistledown, takes a full rest and restocks torches.
  12. **Permission probes:** Daniel uses the API with his own session. Results are in the issue tracker's "Not issues" section; all held.
  13. **Two tabs:** Emma's spend in one tab appears in her other tab.
  14. **Simultaneous edit:** Alex and Emma set Pudding's pips at the same moment. Alex's write wins; Emma is told someone else changed the mouse first.
  15. Robin switches to the dark theme mid-session.
  16. Alex updates the garden hex's GM notes and generates "The Candy Tower" for next time (8 interactions).
  17. Alex ends the session and shares the recap.
- **Mechanics:** damage, treasure and pips, gifts, XP, community spending, travel, banking, rests, restocking, permissions, concurrency, theme.
- **Final state:** the party is home, richer; the cult is stronger, Shiga is in the hut, and the next site is ready. The campaign is in a state the GM can keep running.

## Replay after the fixes (fresh campaign, fresh accounts)

The problem workflows ran again in a new campaign, to check the fixes outside the playtest data. Results are in [improvements.md](improvements.md#verification).
