#!/usr/bin/env python3
"""Generate Adaption-ready JSONL from curated as-consumed staples.

Rules:
- Python ALWAYS computes claimed_totals (never LLM).
- Random 5–8 pantry subsets per example.
- Slot-coherent breakfast / lunch / dinner.
"""

from __future__ import annotations

import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "adapt_seed.jsonl"

# Mirror of data/staples.ts (keep in sync when expanding)
STAPLES = [
    {"id": "oats_cooked", "slot": "breakfast", "g": 234, "kcal": 71, "p": 2.5, "na": 4, "cost": 0.12},
    {"id": "eggs_scrambled", "slot": "breakfast", "g": 100, "kcal": 149, "p": 10, "na": 152, "cost": 0.45},
    {"id": "greek_yogurt_plain", "slot": "breakfast", "g": 170, "kcal": 59, "p": 10.2, "na": 36, "cost": 0.65},
    {"id": "banana_raw", "slot": "any", "g": 118, "kcal": 89, "p": 1.1, "na": 1, "cost": 0.15},
    {"id": "peanut_butter", "slot": "breakfast", "g": 32, "kcal": 588, "p": 25, "na": 17, "cost": 0.40},
    {"id": "chicken_breast_cooked", "slot": "savory", "g": 140, "kcal": 165, "p": 31, "na": 74, "cost": 0.85},
    {"id": "brown_rice_cooked", "slot": "savory", "g": 195, "kcal": 112, "p": 2.3, "na": 5, "cost": 0.18},
    {"id": "black_beans_cooked", "slot": "savory", "g": 172, "kcal": 132, "p": 8.9, "na": 1, "cost": 0.22},
    {"id": "lentils_cooked", "slot": "savory", "g": 198, "kcal": 116, "p": 9, "na": 2, "cost": 0.24},
    {"id": "broccoli_cooked", "slot": "savory", "g": 156, "kcal": 35, "p": 2.4, "na": 41, "cost": 0.35},
    {"id": "spinach_raw", "slot": "any", "g": 30, "kcal": 23, "p": 2.9, "na": 79, "cost": 0.50},
    {"id": "sweet_potato_baked", "slot": "savory", "g": 114, "kcal": 90, "p": 2, "na": 36, "cost": 0.25},
    {"id": "canned_tuna_water", "slot": "savory", "g": 140, "kcal": 86, "p": 19, "na": 247, "cost": 0.95},
    {"id": "whole_wheat_bread", "slot": "any", "g": 56, "kcal": 247, "p": 13, "na": 400, "cost": 0.30},
    {"id": "apple_raw", "slot": "snack", "g": 182, "kcal": 52, "p": 0.3, "na": 1, "cost": 0.28},
    {"id": "milk_lowfat", "slot": "breakfast", "g": 244, "kcal": 42, "p": 3.4, "na": 44, "cost": 0.20},
    {"id": "cottage_cheese", "slot": "breakfast", "g": 113, "kcal": 72, "p": 12, "na": 330, "cost": 0.55},
    {"id": "tofu_firm", "slot": "savory", "g": 126, "kcal": 144, "p": 17, "na": 14, "cost": 0.40},
    {"id": "quinoa_cooked", "slot": "savory", "g": 185, "kcal": 120, "p": 4.4, "na": 7, "cost": 0.35},
    {"id": "chickpeas_cooked", "slot": "savory", "g": 164, "kcal": 164, "p": 8.9, "na": 7, "cost": 0.25},
    {"id": "frozen_berries", "slot": "any", "g": 140, "kcal": 57, "p": 0.7, "na": 1, "cost": 0.55},
    {"id": "turkey_breast_cooked", "slot": "savory", "g": 85, "kcal": 135, "p": 30, "na": 50, "cost": 0.90},
    {"id": "eggs_hard_boiled", "slot": "any", "g": 100, "kcal": 155, "p": 13, "na": 124, "cost": 0.45},
]

LOOKUP = {s["id"]: s for s in STAPLES}


def totals(items: list[dict]) -> dict:
    kcal = prot = sodium = cost = 0.0
    for it in items:
        row = LOOKUP[it["food_id"]]
        m = it["grams"] / 100.0
        kcal += row["kcal"] * m
        prot += row["p"] * m
        sodium += row["na"] * m
        cost += row["cost"] * m
    return {
        "kcal": round(kcal),
        "protein_g": round(prot, 1),
        "sodium_mg": round(sodium),
        "est_cost_usd": round(cost, 2),
    }


def main(n: int = 350) -> None:
    random.seed(42)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    ids = list(LOOKUP.keys())
    written = 0
    with OUT.open("w", encoding="utf-8") as f:
        attempts = 0
        while written < n and attempts < n * 5:
            attempts += 1
            pantry = random.sample(ids, k=min(len(ids), random.randint(6, 8)))
            b_pool = [i for i in pantry if LOOKUP[i]["slot"] in ("breakfast", "any")]
            s_pool = [i for i in pantry if LOOKUP[i]["slot"] in ("savory", "any")]
            if not b_pool or len(s_pool) < 2:
                continue

            b_items = [
                {"food_id": fid, "grams": LOOKUP[fid]["g"]}
                for fid in random.sample(b_pool, k=min(2, len(b_pool)))
            ]
            l_items = [
                {"food_id": fid, "grams": LOOKUP[fid]["g"]}
                for fid in random.sample(s_pool, k=min(2, len(s_pool)))
            ]
            d_items = [
                {"food_id": fid, "grams": LOOKUP[fid]["g"]}
                for fid in random.sample(s_pool, k=min(3, len(s_pool)))
            ]

            meals = [
                {"meal": "breakfast", "items": b_items, "claimed_totals": totals(b_items)},
                {"meal": "lunch", "items": l_items, "claimed_totals": totals(l_items)},
                {"meal": "dinner", "items": d_items, "claimed_totals": totals(d_items)},
            ]
            day_kcal = sum(m["claimed_totals"]["kcal"] for m in meals)
            day_prot = round(sum(m["claimed_totals"]["protein_g"] for m in meals), 1)
            day_cost = round(sum(m["claimed_totals"]["est_cost_usd"] for m in meals), 2)

            prompt = (
                f"Pantry available: {', '.join(pantry)}. "
                f"Goal: ~{day_kcal} kcal, >= {int(day_prot)}g protein, budget <= ${day_cost + 1.5:.2f}. "
                "Output valid JSON using only pantry food_id and grams. Do not invent nutrition totals."
            )
            # completion omits claimed_totals so the model learns food_id+grams only;
            # Adaption training can still use full meals with totals if preferred.
            completion_meals = [
                {"meal": m["meal"], "items": m["items"], "claimed_totals": m["claimed_totals"]}
                for m in meals
            ]
            record = {"prompt": prompt, "completion": json.dumps({"meals": completion_meals})}
            f.write(json.dumps(record) + "\n")
            written += 1

    print(f"Wrote {written} examples to {OUT}")


if __name__ == "__main__":
    main()
