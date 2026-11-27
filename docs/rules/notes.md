# Notes and handouts

Not an SRD rule: this is the app's sharing model (backlog B-052). Code: `packages/server/src/modules/notes/` (`policy.ts` decides access, `service.ts` projects links). Tests: `packages/server/test/integration/notes.test.ts`, E2E journey (h).

## Who can read a note

| Visibility     | Readers                                 | Typical use                                            |
| -------------- | --------------------------------------- | ------------------------------------------------------ |
| Party          | Everyone in the campaign                | Shared rumours, a handout the mice have found          |
| Chosen members | The author, the members picked, the GMs | A secret only one mouse learned                        |
| GM only        | The author and the GMs                  | GM prep and handout drafts; a player's plan for the GM |
| Private        | Only the author, **not even the GMs**   | A player's own journal                                 |

- Readers are enforced on the server for every request; a player never receives a note they cannot read.
- Realtime: changes to party and chosen-members notes are announced to everyone (the announcement carries no content), GM-only changes only on the GM channel, private changes to no one.
- Sharing a note with the whole party adds one line to the campaign log ("Gemma shares a note: The old map").

## Who can change a note

- The author can edit and delete it.
- GMs can edit notes written by any GM (shared handouts) and notes whose author has left, and can delete any note they can read (moderation). They cannot read, edit or delete private notes.
- Edits use optimistic concurrency: a stale version is refused with `VERSION_CONFLICT` and the latest version is loaded.

## Links to places

A note can link to one hex (by its coordinates on the campaign map) or one settlement. Links follow the map's fog of war:

- Players see a link only when the hex (or the settlement's hex) is revealed to them; otherwise the note shows no link.
- Players can only link to places they can see (`LINK_NOT_FOUND` otherwise).
- The map's hex inspector lists the notes linked to that hex and offers "Add a note here"; a note's link opens the map with that hex selected.
