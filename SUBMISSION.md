# LaunchHacks V — Devpost notes (PantryCheck)

## Deliverables

| # | Field | What to provide |
|---|---|---|
| 1 | Project name | PantryCheck |
| 2 | Tagline | AI plans your pantry meals; our deterministic auditor refuses to let it lie. |
| 3 | Writeup | Copy from [below](#devpost-writeup-copy-paste) |
| 4 | Demo video | Live screen recording of the real app (Cook → Generate → Compare → Recall Watch → Adaption demo) |
| 5 | Demo link | Vercel URL, or Adaption app, or clone + `npm run dev` |
| 6 | GitHub | https://github.com/SahanaDil/pantrycheck |
| 7 | Built with | Next.js, TypeScript, Tailwind, Adaption Labs, openFDA, FSIS |
| 8 | Sponsor track | **Best Use of Adaption** |

## Devpost writeup (copy-paste)

**Tagline:** AI plans your pantry meals; our deterministic auditor refuses to let it lie.

**Inspiration:** Eating healthy on a budget from a half-empty pantry is hard. Chatbots invent macros and ignore recalls. We built PantryCheck to close the loop: plan only from foods you have, then verify before anything is shown.

**What it does:** Cook from Pantry · Shop stub · Safety (FDA/FSIS Recall Shield) · Compare (raw LLM vs audited) · Prep Ahead · Save Plan (localStorage). No login.

**How we built it:** Next.js App Router + Tailwind · closed-world USDA-aligned staples · Adaption Labs seed adaption + AutoScientist Tiny for the planner · deterministic TypeScript auditor (macro math, allergens, slot-safe repair) · openFDA + FSIS recall APIs with cache and static fallback.

**Challenges:** Keeping LLM outputs inside a strict ingredient slot grammar while still feeling creative; honest degradation when APIs time out.

**Accomplishments:** Side-by-side Compare mode that surfaces macro hallucination vs USDA-verified totals; recall matching without blanket-banning staples.

**What we learned:** Hybrid neuro-symbolic design — let the model propose, let the code enforce.

**AI tools (cite on Devpost):**

- **Adaption Labs** — dataset adaption and AutoScientist Tiny training for the domain-constrained meal planner.
- **Cursor / Grok** — coding assistance on the Next.js app and auditor.

## Repo checklist

- [ ] Repo public (or judges can access)
- [ ] README: `npm install && npm run dev`
- [ ] No `.env` / `.env.local` secrets committed
- [ ] Devpost: repo URL + video URL + Adaption track
- [ ] `npm run build` passes locally
