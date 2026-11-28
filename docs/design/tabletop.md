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

## Implemented: pings and mouse tokens

**Pings.** Anyone in the campaign picks the **Ping** tool (or Alt-clicks with any tool) and taps the map: two rings ripple out for about two seconds with the pinger's name, in a colour that stays the same for each member, on every open map and on the shared screen. Screen readers hear "Pip pinged the map".

- Nothing is stored. `map.ping` publishes one realtime event carrying the position, a ping id and the display name (the one event that carries data, see docs/rebuild/08 §3). The sender draws its ping at once and ignores the echo with the same id.
- Fog of war: a player's ping goes to everyone, since players only know revealed hexes. A GM's ping on a hidden hex, or off the map, goes to GMs only, and the shared screen also leaves out pings that aren't on a revealed hex.
- Each member can send at most 5 pings in 3 seconds (counted per server instance); extra pings are dropped quietly rather than refused.
- With reduced motion the ring doesn't pulse: it is drawn once and disappears when the ping ends.

**Mouse tokens.** Every living mouse of the campaign has a token: its portrait cropped to a circle, or its initial. A token rides with the party token, ringed round it, until someone drags it onto another hex. That splits it off, and its name is shown under it. Dropping it back on the party hex rejoins the party, and it follows the party on travel again.

- A mouse's player and the GM may move it. Players may drop it only on revealed hexes; the GM on any hex of the map. Dropped anywhere else it snaps back, and the server answers "off the map" the same way for a hidden hex as for empty space, so tokens can't be used to probe the fog.
- Players see a token with the party only when they can see the party, and a split-off token only on a revealed hex. A move between two hidden hexes is announced to GMs only.
- Moving a token is not logged. Dead mice leave the map.
- Keyboard and screen readers: the map's side panel lists where each mouse is. With a hex selected, it offers "Move {name} here" and "Send {name} back to the party".
- Storage: a `map_token` row per split-off mouse (no row means "with the party"). It is deleted with the character or the map.

## Recommended next steps (in order of value per effort)

| Idea                                                                                                                                                    | How it fits                                                                       | Effort |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------ |
| **Encounter cards on the shared screen.** The GM "shows" a creature, site room or handout; it appears large on the shared screen and in players' views. | Reuses creatures, sites and notes; adds a "currently shown" pointer per campaign. | S–M    |
| **Location maps for adventure sites.** An uploaded image per site, with room markers and mouse tokens; GM reveals rooms.                                | The same canvas and object model with an image background instead of hexes.       | M      |
| **Subtle animation.** The party token walks along the route on travel; revealed hexes fade in.                                                          | Canvas-only, honours reduced motion.                                              | S      |

Not recommended: grids with measured movement, initiative trackers with turn timers, dynamic lighting, character sheets embedded in the canvas. Mausritter's rules don't need them, and they bring Roll20's complexity.

## Technical notes

Pings showed the pattern for realtime events that carry data: one event type on the same SSE channel, validated on the client, with no state on the server. "Currently shown" can reuse it. Location maps can reuse the token model (a position per mouse) and the object model on an image background.
