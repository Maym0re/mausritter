# Character portraits

## What is implemented

- Owners and GMs can add, replace and remove a portrait on any character they can edit (`character.setPortrait`, `character.removePortrait`). Creature sheets are GM-only, so their portraits are too.
- The browser centre-crops the picture to 4:5 and scales it to 480 × 600, then encodes WebP (JPEG where the browser can't encode WebP). Typical size is 30–80 KB. Pictures up to 25 MB are accepted for cropping.
- The server trusts nothing from the client. It checks the file signature (PNG, JPEG or WebP), at most 512 KB and 1600 px on the longer side, and the same character policy as every other edit.
- Storage reuses the asset store (ADR 0012): one asset per character. Replacing or removing a portrait deletes the old asset, and deleting the character deletes it too. The map image quota now counts only images placed on the map.
- Portraits are served by `/api/assets/{campaignId}/{assetId}` to members who can see the character, with `nosniff` and a `default-src 'none'` CSP.
- Placeholder: a drawn mouse head, no third-party art. The portrait is shown on the sheet and on the shared screen.
- Tests: `packages/server/test/integration/portraits.test.ts` covers ownership, the GM, other players, outsiders, bad files, replacement, visibility of creature portraits and deletion.

## AI-generated portraits: findings (2026-11)

The request was for an option that is free, needs no credentials and no extra infrastructure. None of the options meets all three reliably.

| Option                                          | Cost / keys                           | Problems                                                                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pollinations.ai legacy image URL                | No key, free                          | Anonymous use is rate-limited per IP and best-effort; the newer gateway requires keys; reports conflict on how long keyless access will last. Prompts go to a third party. Not something to build a feature on. |
| AI Horde (Stable Horde)                         | Free; anonymous key `0000000000`      | Volunteer-run queue: anonymous requests have the lowest priority, so waits can be minutes at peak. A shared app key spends "kudos" and can run dry. Output depends on volunteers' models.                       |
| Cloudflare Workers AI (FLUX.1 schnell)          | Free daily allowance (10,000 neurons) | Needs a Cloudflare account and an API token, i.e. credentials and a new provider. Paid beyond the free tier.                                                                                                    |
| Hugging Face, Gemini/Imagen, OpenAI and similar | Keys; free tiers change               | Credentials; free tiers are rate-limited or need billing set up.                                                                                                                                                |
| Users bring their own API key                   | The user pays                         | Asks players to handle API keys, and we would have to store secrets. Too complex for the audience.                                                                                                              |
| Run a model in the browser (WebGPU)             | Free                                  | Downloads of 1–2 GB, slow or unsupported on phones, inconsistent results.                                                                                                                                       |

Other concerns:

- **Licensing:** model licences vary (FLUX.1 schnell is Apache 2.0; SDXL is OpenRAIL++), and providers' terms for outputs differ.
- **Privacy:** descriptions of characters (and sometimes people) are sent to third parties.
- **Moderation:** user-written prompts need it.
- **Style:** results won't match the hand-drawn identity.

**Recommendation:** don't add AI generation. Better, cheaper options in keeping with the game:

1. **A portrait maker drawn in the app.** Layered SVG parts (head, ears, coat pattern coloured from the sheet's coat, cloak, held item), with a random roll like character creation. No cost, no network, consistent style. Small to medium effort.
2. **A curated set of portraits** in the style of the landing artwork, if the artist is willing. Players pick one, and it is stored like an upload.

If AI is wanted later, the least risky route is an optional provider behind the GM's own API key, set per campaign, off by default.

Sources: [Pollinations notes (Novita)](https://blogs.novita.ai/free-ai-image-generation-api-no-key-required/), [Pollinations cheat sheet](https://michaelcurrin.github.io/dev-cheatsheets/cheatsheets/artificial-intelligence/pollinations-ai.html), [AI Horde](https://github.com/thearchiver/ai-horde), [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).
