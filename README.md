# PantryCheck

**AI plans your pantry meals; our deterministic auditor refuses to let it lie.**

Agentic pantry coach for LaunchHacks V — Adaption-trained planner + USDA macro audit + FDA/FSIS Recall Shield. No login. Vercel-ready.

### Product app (auditor + Recall Shield)

![PantryCheck — pantry pyramid, goals, USDA-verified meals + Recall Watch](docs/pantrycheck-demo.png)

### Adaption-trained planner ([live demo](https://pantrycheck.adaptionlabs.app))

![Adaption Pantry Meal Planner — single-shot JSON from pantry + targets](docs/adaption-demo.png)

## Why

Students and families ask AI for cheap high-protein meals from what’s in the kitchen — and AI lies: fake protein math, ingredients you don’t own, zero recall awareness. PantryCheck closes the loop:

**Plan → USDA audit → slot-safe repair → FDA/FSIS Recall Shield → show (or honest refusal).**

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
# Optional: generate Adaption seed JSONL
python scripts/generate_seed.py
```

Copy `.env.example` → `.env.local` and add `ADAPTION_API_KEY` / `ADAPTION_ENDPOINT` when ready. The app runs without them (local fallback planner).

## Deploy (Vercel)

```bash
npx vercel
```

Set the same env vars in the Vercel project dashboard.

## Architecture

| Piece | Role |
|---|---|
| `data/staples.ts` | As-consumed USDA-aligned staples (closed world) |
| `lib/planner.ts` | Adaption call + deterministic fallback |
| `lib/auditor.ts` | Macro math, allergens, slot-safe repair |
| `lib/recallShield.ts` | openFDA + FSIS with cache + static fallback |
| `app/api/*` | Stateless Route Handlers |
| UI | Cook / Shop stub / Safety · Compare · Prep Ahead · Save Plan |

Shared `lib/` math is used by API routes so spotty-signal fallbacks stay honest (timeouts → local planner + cached recalls).

## Devpost blurb

PantryCheck is an agentic pantry coach: it plans meals only from foods you have (or a strict budget stub), then a deterministic auditor verifies USDA macros and checks FDA/FSIS recalls before anything is shown. Adaption trains the domain-constrained planner; TypeScript enforces hard nutrition and safety guarantees — a hybrid neuro-symbolic loop. Compare mode shows raw LLM hallucination vs PantryCheck’s USDA + Safety Verified plan.

## Disclaimer

Educational tool only — **not medical advice**. Costs are approximate. Recall matches usually require checking **brand/lot** on official FDA/FSIS pages.

## License

MIT
