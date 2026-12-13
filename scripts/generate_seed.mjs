import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, "..", "data", "adapt_seed.jsonl");

const STAPLES = [
  { id: "oats_cooked", slot: "breakfast", g: 234, kcal: 71, p: 2.5, na: 4, cost: 0.12 },
  { id: "eggs_scrambled", slot: "breakfast", g: 100, kcal: 149, p: 10, na: 152, cost: 0.45 },
  { id: "greek_yogurt_plain", slot: "breakfast", g: 170, kcal: 59, p: 10.2, na: 36, cost: 0.65 },
  { id: "banana_raw", slot: "any", g: 118, kcal: 89, p: 1.1, na: 1, cost: 0.15 },
  { id: "peanut_butter", slot: "breakfast", g: 32, kcal: 588, p: 25, na: 17, cost: 0.4 },
  { id: "chicken_breast_cooked", slot: "savory", g: 140, kcal: 165, p: 31, na: 74, cost: 0.85 },
  { id: "brown_rice_cooked", slot: "savory", g: 195, kcal: 112, p: 2.3, na: 5, cost: 0.18 },
  { id: "black_beans_cooked", slot: "savory", g: 172, kcal: 132, p: 8.9, na: 1, cost: 0.22 },
  { id: "lentils_cooked", slot: "savory", g: 198, kcal: 116, p: 9, na: 2, cost: 0.24 },
  { id: "broccoli_cooked", slot: "savory", g: 156, kcal: 35, p: 2.4, na: 41, cost: 0.35 },
  { id: "spinach_raw", slot: "any", g: 30, kcal: 23, p: 2.9, na: 79, cost: 0.5 },
  { id: "sweet_potato_baked", slot: "savory", g: 114, kcal: 90, p: 2, na: 36, cost: 0.25 },
  { id: "canned_tuna_water", slot: "savory", g: 140, kcal: 86, p: 19, na: 247, cost: 0.95 },
  { id: "whole_wheat_bread", slot: "any", g: 56, kcal: 247, p: 13, na: 400, cost: 0.3 },
  { id: "milk_lowfat", slot: "breakfast", g: 244, kcal: 42, p: 3.4, na: 44, cost: 0.2 },
  { id: "cottage_cheese", slot: "breakfast", g: 113, kcal: 72, p: 12, na: 330, cost: 0.55 },
  { id: "tofu_firm", slot: "savory", g: 126, kcal: 144, p: 17, na: 14, cost: 0.4 },
  { id: "quinoa_cooked", slot: "savory", g: 185, kcal: 120, p: 4.4, na: 7, cost: 0.35 },
  { id: "chickpeas_cooked", slot: "savory", g: 164, kcal: 164, p: 8.9, na: 7, cost: 0.25 },
  { id: "frozen_berries", slot: "any", g: 140, kcal: 57, p: 0.7, na: 1, cost: 0.55 },
  { id: "turkey_breast_cooked", slot: "savory", g: 85, kcal: 135, p: 30, na: 50, cost: 0.9 },
  { id: "eggs_hard_boiled", slot: "any", g: 100, kcal: 155, p: 13, na: 124, cost: 0.45 },
];

const LOOKUP = Object.fromEntries(STAPLES.map((s) => [s.id, s]));

function totals(items) {
  let kcal = 0,
    prot = 0,
    sodium = 0,
    cost = 0;
  for (const it of items) {
    const row = LOOKUP[it.food_id];
    const m = it.grams / 100;
    kcal += row.kcal * m;
    prot += row.p * m;
    sodium += row.na * m;
    cost += row.cost * m;
  }
  return {
    kcal: Math.round(kcal),
    protein_g: Math.round(prot * 10) / 10,
    sodium_mg: Math.round(sodium),
    est_cost_usd: Math.round(cost * 100) / 100,
  };
}

function sample(arr, k) {
  const copy = [...arr];
  const out = [];
  while (out.length < k && copy.length) {
    const i = Math.floor(Math.random() * copy.length);
    out.push(copy.splice(i, 1)[0]);
  }
  return out;
}

const n = 350;
const ids = Object.keys(LOOKUP);
let written = 0;
let attempts = 0;
const lines = [];

while (written < n && attempts < n * 5) {
  attempts++;
  const pantry = sample(ids, 6 + Math.floor(Math.random() * 3));
  const bPool = pantry.filter((i) => ["breakfast", "any"].includes(LOOKUP[i].slot));
  const sPool = pantry.filter((i) => ["savory", "any"].includes(LOOKUP[i].slot));
  if (!bPool.length || sPool.length < 2) continue;

  const bItems = sample(bPool, Math.min(2, bPool.length)).map((fid) => ({
    food_id: fid,
    grams: LOOKUP[fid].g,
  }));
  const lItems = sample(sPool, Math.min(2, sPool.length)).map((fid) => ({
    food_id: fid,
    grams: LOOKUP[fid].g,
  }));
  const dItems = sample(sPool, Math.min(3, sPool.length)).map((fid) => ({
    food_id: fid,
    grams: LOOKUP[fid].g,
  }));

  const meals = [
    { meal: "breakfast", items: bItems, claimed_totals: totals(bItems) },
    { meal: "lunch", items: lItems, claimed_totals: totals(lItems) },
    { meal: "dinner", items: dItems, claimed_totals: totals(dItems) },
  ];
  const dayKcal = meals.reduce((a, m) => a + m.claimed_totals.kcal, 0);
  const dayProt = Math.round(meals.reduce((a, m) => a + m.claimed_totals.protein_g, 0) * 10) / 10;
  const dayCost = Math.round(meals.reduce((a, m) => a + m.claimed_totals.est_cost_usd, 0) * 100) / 100;

  const prompt = `Pantry available: ${pantry.join(", ")}. Goal: ~${dayKcal} kcal, >= ${Math.floor(dayProt)}g protein, budget <= $${(dayCost + 1.5).toFixed(2)}. Output valid JSON using only pantry food_id and grams. Do not invent nutrition totals.`;
  lines.push(JSON.stringify({ prompt, completion: JSON.stringify({ meals }) }));
  written++;
}

fs.writeFileSync(OUT, lines.join("\n") + "\n");
console.log(`Wrote ${written} examples to ${OUT}`);
