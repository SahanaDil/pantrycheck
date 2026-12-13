# LaunchHacks V — Devpost Submission (PantryCheck)

## Deliverables checklist

| # | Devpost field | What to provide |
|---|---|---|
| 1 | **Project name** | PantryCheck |
| 2 | **Tagline** | AI plans your pantry meals; our deterministic auditor refuses to let it lie. |
| 3 | **Elevator pitch / Inspiration** | See [Devpost writeup](#devpost-writeup-copy-paste) below |
| 4 | **Demo video** | 2–3 min **screen recording** of the live app (not AI-generated UI video) — [script](#demo-video--2-minute-script) |
| 5 | **Try it / Demo link** | Deployed Vercel URL if you have one, or state “clone + `npm run dev`” |
| 6 | **GitHub repository** | Public repo with commit history — [push instructions](#push-to-github) |
| 7 | **Built with** | Next.js, TypeScript, Tailwind, Adaption Labs, openFDA, FSIS |
| 8 | **Sponsor track** | Opt into **Best Use of Adaption** |

---

## Push to GitHub

`gh` CLI is optional. Use the website + git:

1. On [github.com/new](https://github.com/new), create a repository (e.g. `pantrycheck`). **Do not** add README, .gitignore, or license (this repo already has them).
2. In PowerShell from the project root:

```powershell
cd E:\launchxhack
git remote add origin https://github.com/YOUR_USERNAME/pantrycheck.git
git branch -M main
git push -u origin main
```

If `origin` already exists, update the URL then push:

```powershell
git remote set-url origin https://github.com/YOUR_USERNAME/pantrycheck.git
git push -u origin main
```

3. Paste the GitHub URL on Devpost next to your video link.

**Before pushing:** confirm `.env.local` is **not** tracked (`git status` should not list it). This repo ignores `.env`, `.env.local`, and `node_modules` via `.gitignore`.

---

## Demo video — record the real app

Judges expect a **live screen capture** of PantryCheck running in the browser, with your voiceover. Do **not** submit only an AI-generated product video.

### Recording tools (pick one)

| Platform | How |
|---|---|
| Windows | `Win + G` → Capture → Record |
| Any | [OBS Studio](https://obsproject.com/) or [Loom](https://www.loom.com/) |

### Before you record

1. `npm install` (once) → `npm run dev`
2. Open [http://localhost:3000](http://localhost:3000)
3. Start on **Cook from Pantry**; close unrelated tabs; browser zoom ~110%

### Demo video — 2-minute script

| Time | Say (voiceover) | Do on screen |
|---|---|---|
| **0:00–0:20** | “Students and families ask AI for cheap high-protein meals from what’s in the kitchen — and AI lies. It hallucinates protein, adds ingredients you don’t own, and never checks FDA recalls. PantryCheck lets AI plan while a deterministic USDA and FDA auditor refuses to let bad math reach your plate.” | Show PantryCheck hero / Cook view |
| **0:20–0:35** | “Pick what’s actually in your kitchen.” | Tap icon pantry chips; show selections |
| **0:35–0:45** | “Set protein target and budget.” | Adjust sliders |
| **0:45–0:55** | “Generate — Adaption or local fallback plans, then we audit every macro.” | Click **Generate verified plan** |
| **0:55–1:10** | “USDA + Safety Verified — not vibes.” | Green trust banner; meal bento cards; ± servings |
| **1:10–1:30** | “Same pantry — raw LLM invents numbers; we recompute every gram.” | **Compare vs raw LLM** — red claimed vs green verified |
| **1:30–1:45** | “Recall Shield on eggs and chicken — always check brand and lot on FDA/FSIS.” | **Safety** tab; recall alerts |
| **1:45–2:00** | “We adapted a verified JSON seed on Adaption Labs and trained AutoScientist Tiny for the planner, with a local fallback so demos never die. PantryCheck: AI plans; our auditor refuses to let it lie.” | App hero or optional Adaption dashboard screenshot |

Full script (same content): [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md).

### Upload

- Export **MP4** (1080p if possible)
- YouTube **Unlisted** or Google Drive
- Paste the URL on Devpost with your GitHub link

---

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
- **Cursor / Grok** — coding assistance, scaffolding, and iteration on the Next.js app and auditor logic.

---

## Repository checklist

- [ ] Repo public (or judges can access)
- [ ] Multiple commits with clear messages (`git log --oneline`)
- [ ] README: `npm install && npm run dev`
- [ ] No `.env` / `.env.local` secrets committed
- [ ] Devpost: repo URL + video URL + Adaption track
- [ ] `npm run build` passes locally

## Local verify

```bash
npm install
npm run dev
npm run build
```