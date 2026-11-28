# Game sessions and recaps

Not an SRD rule: the app's session log (backlog B-063). Code: `packages/server/src/modules/sessions/` (`recap.ts` builds the draft). Tests: `packages/server/test/unit/recap.test.ts`, `packages/server/test/integration/sessions.test.ts`, E2E journey (p).

- **Numbering.** Sessions are numbered 1, 2, 3… per campaign. Only one can be in progress; the GM starts it (with an optional title) and ends it, from the sessions page or the table screen. Both are logged for everyone.
- **What a session covers.** The log entries between its start and end, and the game time on the clock (e.g. "Day 1, Morning Watch → Day 2, Evening Watch (6 Watches)").
- **Recap draft.** Ending a session writes a draft from the session's **public** log entries only — never hidden GM rolls — grouped as Travel, Weather, Danger (damage, failed STR saves and miscasts), Magic, Discoveries (hexes revealed, notes shared, shared generator results), Encounters (reactions and table rolls), Hirelings and New faces. Repeated lines are collapsed ("Rumours (d6) (×3)").
- **Editing and sharing.** The GM edits the title and recap, shares it with players (or stops sharing), and can rewrite the draft from the log. Players see the list of sessions and a recap once it is shared.
