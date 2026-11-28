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

## Implemented: encounter cards

The GM puts one thing on the table at a time:

- **A character sheet:** usually a creature, shown with its name and portrait.
- **A bestiary creature:** its SRD stat block, attacks and wants.
- **A note or handout:** its title and text.
- **A site room:** its type and the SRD detail.
- **The GM's own card:** a title and text.

Any card can carry a line for the table ("It watches you from the rafters."). Showing a card replaces the one on the table.

- **Where the GM shows a card from:** the "On the table" panel on the table screen, which covers every kind, or the "Show to the table" button on a character sheet, a note and each room of a site. The panel also takes the card away.
- **Where the table sees it:**
  - on the shared screen, large, over the map;
  - on players' screens, as a dialog that pops up on any campaign page whenever a new card is shown;
  - on the campaign page, so a player who closed the dialog can read it again.
    The log records "Gemma shows the table: …"; taking a card away is not logged.
- **A snapshot, not a link:** the card copies what the GM chose when it is shown. Players never get the source's GM notes, a room's notes, a creature sheet's stats, or later edits. A creature's portrait, which is otherwise GM prep, can be loaded by members only while its card is on the table.
- **Permissions:** only GMs show and hide cards. A GM can show only what they can read, so another member's private note stays private, and only things from the same campaign. Members read the current card through `cards.shown`; `card.changed` tells screens to refetch it.
- **Storage:** one `shown_card` row per campaign: content as JSON, the caption, and the portrait asset with `on delete set null`.

## Implemented: location maps for adventure sites ("Places")

- **Adding a map:** a GM uploads a picture on an adventure site's page: a drawn map, a photo of a hand-drawn one, or anything else. It is shrunk in the browser and checked on the server, like map images (PNG, JPEG or WebP, 2 MB, 4096 px).
- **The place page** (`/c/{id}/places/{site}`) shows the picture with:
  - room pins, drawn as numbered circles: dashed while hidden, solid once revealed;
  - mouse tokens: portrait or initial.
- **What the GM does there:**
  - pin a room ("Place room 2 on the map", then click), drag it, or nudge it with the arrow keys;
  - remove a pin;
  - reveal a room;
  - tick "Players can open this map";
  - replace the picture (the pins stay), or remove the map.
- **What players see:** shared maps only, listed under **Places** on the campaign page.
  - Only revealed rooms that are pinned, by number. Never a room's type (a "Trap" pin would give it away), and nothing else from the site's prep.
  - The picture itself is served to players only while the map is shared.
- **Mice:**
  - Every living mouse can stand on a place's map: drag a token from the "Mice" list onto the picture, or use "Put {name} on the map".
  - Dragging it off the picture, or "Take {name} off the map", removes it.
  - Players move their own mice, and only on a shared map; the GM moves any mouse.
  - Positions are fractions of the picture, so they survive a replaced image of another size.
- **Shared screen:** a "Show" picker switches between the hex map and any shared place. It draws exactly the players' view.
- **Realtime:** `location.changed` goes to everyone while the map is shared (or was a moment ago), otherwise to GMs only.
- **Storage:** two tables.
  - `site_location`: the image, `shared`, and the pins as JSON aligned with the site's rooms. Removing a room removes its pin and keeps the others on their rooms. The image is deleted with the map or the site.
  - `site_token`: one row per mouse on a place's map.
- **Built with plain HTML rather than the canvas:** pins and tokens are real buttons (focusable, named, nudged with the arrow keys). A single image with a few dozen markers doesn't need Konva.

## Implemented: fog and pings on location maps

**Fog of war.** "Cover the map with fog" hides the whole picture. Two brushes, **Clear fog** and **Add fog**, paint on a grid of 32 columns (rows follow the picture's shape, at most 64). "Cover everything" and "Remove the fog" reset it. With fog on, revealing a room also clears a round patch around its pin, in the same step. The GM sees the picture through a translucent veil; players see solid fog.

- **Real fog, not a sheet on top:** the GM's browser paints the fog into a copy of the picture (canvas → WebP) and sends it with the grid. Players are only ever served that copy.
  - While there is fog, the original picture is GM-only, including through the asset route.
  - Replacing the picture drops the old copy. Players see "The GM is updating this map…" until the GM's open page sends a new one, which it does by itself.
  - Old copies are deleted when replaced, and with the map or the site.
- **Storage:** `site_location.fog_cells` (one character per cell, null without fog) and `player_asset_id`. `sites.setFog` takes the grid, the fogged copy and an optional room reveal; the copy is required whenever there is fog.

**Pings on places.** The same **Ping** tool (or Alt-click) works on a place; `map.ping` takes an optional `siteId`, and positions are fractions of the picture.

- A player's ping on a shared map reaches everyone.
- A GM's ping reaches players only if the map is shared and the spot isn't fogged; otherwise only GMs.
- Players can't ping a map they can't open.
- The shared screen leaves out pings into the fog.
- The rings are CSS animations (still with reduced motion), and screen readers hear who pinged.

## Implemented: travel animation

- **The party walks:** when the party moves (travel, or the GM placing it), its token glides from the old hex to the new one, and the mice riding with it go along. They share one canvas group, and a Konva tween moves it: about half a second for one hex, at most 1.4 s for a long jump.
- **Revealed hexes fade in:** a hex revealed while the map is open fades in for players over 0.7 s. For GMs, the dark veil over a hidden hex lifts. Hexes already there when the map is first drawn don't animate.
- **Where it runs:** the hex map and the shared screen. Nothing is stored, and no server change was needed.
- **Reduced motion:** with `prefers-reduced-motion`, everything jumps straight to its new state.

## Further ideas

The ideas proposed in this document are all built. Candidates if the table asks for more: footprints along the route already travelled; a "show this to the players" camera that pans the shared screen to a hex; and sound cues for pings, off by default.

Not recommended: grids with measured movement, initiative trackers with turn timers, dynamic lighting, character sheets embedded in the canvas. Mausritter's rules don't need them, and they bring Roll20's complexity.

## Technical notes

Pings showed the pattern for realtime events that carry data: one event type on the same SSE channel, validated on the client, with no state on the server. Encounter cards ended up needing only a notification (`card.changed`) and a snapshot row.
