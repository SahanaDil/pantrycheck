# LaunchHacks V — Submission Guide (PantryCheck)

## What to submit
1. **Working code repository** (GitHub with commit history) — this repo  
2. **Demo video** (2–3 minutes) — screen recording of the live app + voiceover  
3. **Devpost writeup** — use the Inspiration / blurb below  

## Demo video (record this — do not use AI B-roll for the product demo)

### Tools (pick one)
- Windows: `Win + G` → Capture → Record  
- Or OBS Studio / Loom  

### Script (~2 minutes)

**0:00–0:20 — Hook**  
> “Students and families ask AI for cheap high-protein meals from what’s in the kitchen — and AI lies. It hallucinates protein counts, sneaks in ingredients you don’t own, and never checks FDA recalls. We built PantryCheck so an AI can plan, while a deterministic USDA and FDA auditor refuses to let bad math reach your plate.”

**0:20–0:50 — Cook from Pantry**  
1. Show icon pantry chips; select staples  
2. Set protein / budget / allergens  
3. Click **Generate verified plan**  
4. Point at green **USDA + Safety Verified** trust banner  
5. Show meal bento cards + ± servings updating macros  

**0:50–1:20 — Compare**  
1. Click **Compare vs raw LLM**  
2. Show red claimed macros vs green USDA-verified totals  
3. Say: “Same pantry — raw LLM invents numbers; we recompute every gram.”

**1:20–1:40 — Safety**  
1. Open **Safety** tab  
2. Show recall alerts matched to eggs/chicken  
3. “Check brand/lot — we don’t blanket-ban staples.”

**1:40–2:00 — Adaption + close**  
> “We built a verified JSON seed, adapted it on Adaption Labs, and trained AutoScientist Tiny for the planner — with a local fallback so demos never die. PantryCheck: AI plans; our auditor refuses to let it lie.”

### Upload
- YouTube (unlisted) or Google Drive → paste link on Devpost  

## Devpost short blurb

**Tagline:** AI plans your pantry meals; our deterministic auditor refuses to let it lie.

**Inspiration:** Eating healthy on a budget from a half-empty pantry is hard. Chatbots invent macros and ignore recalls. PantryCheck pairs an Adaption-trained planner with a TypeScript USDA auditor and FDA/FSIS Recall Shield.

**What it does:** Cook from Pantry · Shop stub · Safety · Compare · Prep Ahead · Save Plan (localStorage).

**How we built it:** Next.js + Tailwind · Adaption Labs seed + AutoScientist · deterministic auditor · openFDA/FSIS.

**Cite AI tools:** Cursor / Grok used for coding assistance; Adaption Labs for dataset adaption & Tiny training.

## GitHub checklist
- [ ] Repo public (or judges can access)  
- [ ] Multiple commits with clear messages  
- [ ] README runs with `npm install && npm run dev`  
- [ ] No `.env` secrets committed  
- [ ] Link repo + video on Devpost  
- [ ] Opt into **Best Use of Adaption**
