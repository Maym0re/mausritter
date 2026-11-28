# A more interactive table (exploration)

Goal: make shared play more visual without turning Burrow into a virtual tabletop. The constraints are no tactical grid combat, no game engine and no heavy backend for decoration, and the GM can always run things by hand.

## What exists already

- **The hexcrawl map:** Konva canvas, fog of war, markers and images with GM/all visibility, the party token, travel routes, PNG export.
- **Realtime:** notification-only, with presence showing who is online and where.
- **The table screen:** clock, weather, encounters and the shared log.

Everything below builds on these. There is no second map system.

## Prototype implemented: the shared screen

`/c/{id}/present`, linked from the table as "Shared screen":

- what the players may see, large: the map exactly as a player sees it, the current Day/Watch and weather, the party with portraits, HP and conditions, and the last public log entries;
- a full-screen button;
- updates live.

A GM can open it on a TV or projector at a physical table, or share it in a video call for remote games. Hidden hexes, GM-only markers and hidden rolls never appear, even when the GM opens it.

## Recommended next steps (in order of value per effort)

| Idea                                                                                                                                                    | How it fits                                                                                                                 | Effort |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------ |
| **Pings.** Tap the map to show a brief ripple to everyone.                                                                                              | One ephemeral realtime event (no storage); players and the GM point at places while talking.                                | S      |
| **Mouse tokens on the hex map.** Each mouse's portrait as a small token near the party token, or split off when the party splits.                       | A map object kind `token` linked to a character, draggable by its owner or the GM; reuses objects, visibility and realtime. | S–M    |
| **Encounter cards on the shared screen.** The GM "shows" a creature, site room or handout; it appears large on the shared screen and in players' views. | Reuses creatures, sites and notes; adds a "currently shown" pointer per campaign.                                           | S–M    |
| **Location maps for adventure sites.** An uploaded image per site, with room markers and mouse tokens; GM reveals rooms.                                | The same canvas and object model with an image background instead of hexes.                                                 | M      |
| **Subtle animation.** The party token walks along the route on travel; revealed hexes fade in.                                                          | Canvas-only, honours reduced motion.                                                                                        | S      |

Not recommended: grids with measured movement, initiative trackers with turn timers, dynamic lighting, character sheets embedded in the canvas. Mausritter's rules don't need them, and they bring Roll20's complexity.

## Technical notes

Pings and "currently shown" need realtime events that carry data (coordinates, an id) rather than only invalidating queries. That is a small extension of the event schema and the same SSE channel, still with no state stored on the server. Tokens and location maps are ordinary map objects, so permissions, export and realtime come for free.
