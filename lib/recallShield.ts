import { getStaple, STAPLES } from "@/data/staples";
import fallback from "@/data/recall-fallback.json";

export type RecallAlert = {
  source: string;
  title: string;
  reason: string;
  keywords: string[];
  url: string;
  date: string;
  severity: string;
  matchedStapleIds?: string[];
};

function asReason(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(String).join(", ");
  return "Check brand/lot against the official notice";
}

type CacheEntry = { at: number; alerts: RecallAlert[] };

const CACHE_MS = 8 * 60 * 60 * 1000; // 8 hours
let memoryCache: CacheEntry | null = null;

function normalize(s: string): string {
  return s.toLowerCase();
}

const STOP = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "have",
  "been",
  "may",
  "due",
  "product",
  "products",
  "foods",
  "food",
  "recall",
  "recalls",
  "alert",
  "issues",
  "public",
  "health",
  "fsis",
  "fda",
  "containing",
  "possible",
  "ready",
  "eat",
  "fully",
  "cooked",
  "frozen",
  "plastic",
  "packages",
  "package",
  "various",
  "without",
  "benefit",
  "inspection",
  "misbranding",
  "undeclared",
  "allergens",
  "allergen",
  "contamination",
  "contaminated",
  "corp",
  "llc",
  "inc",
]);

function keywordHitsStaple(keyword: string, stapleId: string): boolean {
  const staple = getStaple(stapleId);
  if (!staple) return false;
  const k = normalize(keyword).trim();
  if (k.length < 3 || STOP.has(k)) return false;

  // Prefer explicit recall keywords + meaningful name tokens
  const anchors = new Set(
    [...staple.recallKeywords, ...staple.name.toLowerCase().split(/\s+/)]
      .map((t) => t.trim())
      .filter((t) => t.length >= 3 && !STOP.has(t))
  );

  if (anchors.has(k)) return true;
  // multi-word keyword e.g. "shell egg"
  if (k.includes(" ")) {
    return [...anchors].some((a) => k.includes(a));
  }
  // "egg" in anchors / "oatmeal" contains "oat"
  return [...anchors].some(
    (a) => a === k || (a.length >= 4 && (k.includes(a) || a.includes(k)))
  );
}

function matchAlertsToPantry(
  alerts: RecallAlert[],
  pantryIds: string[]
): RecallAlert[] {
  const ids =
    pantryIds.length > 0 ? pantryIds : STAPLES.map((s) => s.id);
  const matched: RecallAlert[] = [];
  for (const alert of alerts) {
    const hitIds: string[] = [];
    for (const id of ids) {
      if (alert.keywords.some((k) => keywordHitsStaple(k, id))) {
        hitIds.push(id);
      }
    }
    // When caller passed an explicit pantry, only keep alerts that hit it
    if (pantryIds.length > 0) {
      const pantryHits = hitIds.filter((id) => pantryIds.includes(id));
      if (pantryHits.length > 0) {
        matched.push({ ...alert, matchedStapleIds: pantryHits });
      }
    } else if (hitIds.length > 0) {
      matched.push({ ...alert, matchedStapleIds: hitIds.slice(0, 6) });
    }
  }
  return matched;
}

function mergeAlertPools(live: RecallAlert[], fb: RecallAlert[]): RecallAlert[] {
  const seen = new Set<string>();
  const out: RecallAlert[] = [];
  for (const a of [...fb, ...live]) {
    const key = `${a.source}|${a.title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  return out;
}

async function fetchOpenFda(): Promise<RecallAlert[]> {
  const key = process.env.OPENFDA_API_KEY;
  const params = new URLSearchParams({
    search: "status:Ongoing",
    limit: "15",
  });
  const url = `https://api.fda.gov/food/enforcement.json?${params}`;
  const headers: HeadersInit = {};
  if (key) headers.Authorization = `Basic ${key}`;

  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(t);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        product_description?: string;
        reason_for_recall?: string;
        recalling_firm?: string;
        report_date?: string;
        classification?: string;
      }>;
    };
    return (data.results ?? []).map((r) => {
      const desc = r.product_description ?? "FDA food enforcement notice";
      const words = desc.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      return {
        source: "FDA",
        title: `${r.recalling_firm ?? "FDA"} — ${desc.slice(0, 120)}`,
        reason: r.reason_for_recall ?? "Check brand/lot against FDA report",
        keywords: Array.from(new Set(words)).slice(0, 12),
        url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
        date: r.report_date ?? "",
        severity: r.classification ?? "check_lot",
      };
    });
  } catch {
    clearTimeout(t);
    return [];
  }
}

async function fetchFsis(): Promise<RecallAlert[]> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch("https://www.fsis.usda.gov/fsis/api/recall/v/1", {
      signal: controller.signal,
    });
    clearTimeout(t);
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      field_title?: string;
      field_summary?: string;
      field_recall_reason?: string;
      field_product_items?: string;
      field_recall_date?: string;
      field_recall_url?: string;
      field_active_notice?: string;
      field_recall_type?: string;
    }>;
    const active = data
      .filter(
        (r) =>
          String(r.field_active_notice).toLowerCase() === "true" ||
          String(r.field_recall_type ?? "")
            .toLowerCase()
            .includes("active") ||
          String(r.field_recall_type ?? "")
            .toLowerCase()
            .includes("alert")
      )
      .slice(0, 20);

    return active.map((r) => {
      const blob = `${r.field_title ?? ""} ${r.field_product_items ?? ""} ${r.field_summary ?? ""}`;
      const words = blob.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
      return {
        source: "FSIS",
        title: r.field_title ?? "FSIS recall / public health alert",
        reason: asReason(
          r.field_recall_reason ??
            "Check brand/lot; cook poultry/eggs thoroughly when advised"
        ),
        keywords: Array.from(new Set(words)).slice(0, 16),
        url: r.field_recall_url || "https://www.fsis.usda.gov/recalls-alerts",
        date: r.field_recall_date ?? "",
        severity: "check_lot",
      };
    });
  } catch {
    clearTimeout(t);
    return [];
  }
}

export async function getRecallAlerts(pantryIds: string[]): Promise<{
  alerts: RecallAlert[];
  source: "live" | "cache" | "fallback" | "mixed";
}> {
  const fb = fallback as RecallAlert[];
  const now = Date.now();

  let pool: RecallAlert[] = fb;
  let source: "live" | "cache" | "fallback" | "mixed" = "fallback";

  if (memoryCache && now - memoryCache.at < CACHE_MS) {
    pool = memoryCache.alerts;
    source = "cache";
  } else {
    const [fda, fsis] = await Promise.all([fetchOpenFda(), fetchFsis()]);
    const live = [...fda, ...fsis];
    // Always keep curated demo snapshot so eggs/chicken/cereal still surface
    pool = mergeAlertPools(live, fb);
    source = live.length > 0 ? "mixed" : "fallback";
    memoryCache = { at: now, alerts: pool };
  }

  let alerts = matchAlertsToPantry(pool, pantryIds);

  // If live noise matched nothing, still show curated fallback hits
  if (alerts.length === 0) {
    alerts = matchAlertsToPantry(fb, pantryIds);
    if (alerts.length > 0) source = "fallback";
  }

  return { alerts, source };
}
