export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface Model {
  base: number;
  growth_weight: number;
  growth_min: number;
  growth_max: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  category: Record<string, number>;
  default_category: number;
}

export interface Row extends Protocol {
  rank: number;
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  breakdown: {
    base: number;
    category_multiplier: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    growth_pct: number;
  };
  farm_steps: string[];
}

export interface Radar {
  as_of: string;
  source: string;
  floor_usd: number;
  model: Model;
  watchlist_size: number;
  early_size: number;
  rows: Row[];
  live: Array<Protocol & { mcap_tvl: number | null }>;
}

export const MODEL: Model = {
  base: 0.32,
  growth_weight: 0.25,
  growth_min: -50,
  growth_max: 80,
  maturity_floor: 0.85,
  maturity_range: 0.35,
  maturity_days: 1825,
  unknown_age_days: 365,
  default_category: 0.85,
  category: {
    'Chain': 1.45,
    'Layer 1': 1.45,
    'Layer 2': 1.4,
    'Dexs': 1.3,
    'Perps': 1.35,
    'Derivatives': 1.3,
    'Lending': 1.15,
    'CDP': 1.1,
    'Uncollateralized Lending': 1.05,
    'RWA': 1.3,
    'Restaking': 1.15,
    'Restaking Collateral': 1.1,
    'Collateral': 1.1,
    'Risk Curators': 0.55,
    'Onchain Capital Allocator': 0.65,
    'Yield Aggregator': 0.6,
    'Treasury': 0.5,
    'Yield': 0.75,
  },
};

const VERSION = /\s(?:V\d+(?:\.\d+)?|v\d+(?:\.\d+)?|\d+\.\d+)$/;
const EXCHANGE_PREFIX = /^(?:Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const EXCLUDED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX',
]);
const DAY_MS = 86_400_000;

function ageDays(asOf: string, listedAt: string | null): number | null {
  if (!listedAt) return null;
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  const listedMs = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(asOfMs) || !Number.isFinite(listedMs)) return null;
  return Math.max(0, Math.floor((asOfMs - listedMs) / DAY_MS));
}

function preToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

function earlyCandidate(p: Protocol, watchlist: Set<string>, floor: number): boolean {
  return !watchlist.has(p.slug) && preToken(p) && p.tvl_usd < floor &&
    !VERSION.test(p.name) && !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !/\b(?:wrapped|staked|staking)\b/i.test(p.name) && !EXCHANGE_PREFIX.test(p.name);
}

function farmPlan(p: Protocol, age: number | null): string[] {
  const category = (p.category ?? '').toLowerCase();
  const chain = p.chains[0] ?? 'the protocol’s primary chain';
  const capital = p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50;
  const hold = age === null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30;
  let action: string;
  if (/lend|cdp|collateral/.test(category)) action = `Supply $${capital} of a supported stablecoin to ${p.name} on ${chain}`;
  else if (/dex|perp|derivative|basis|leveraged farm/.test(category)) action = `Make one low-size swap or liquidity position in ${p.name} on ${chain}`;
  else if (/rwa/.test(category)) action = `Review eligibility, then purchase or deposit $${capital} in ${p.name} on ${chain}`;
  else if (/curator|allocator|vault|yield/.test(category)) action = `Deposit $${capital} into a diversified ${p.name} vault on ${chain}`;
  else if (/restak|staking/.test(category)) action = `Use the supported staking asset to test one ${p.name} staking route on ${chain}`;
  else if (/prediction/.test(category)) action = `Fund a small position and make one market interaction in ${p.name} on ${chain}`;
  else action = `Connect a funded wallet and complete one core ${p.name} action on ${chain}`;
  return [
    `Set up a separate wallet, verify the official app and network, and keep recovery material offline. Cost: $0. Time: about 5 minutes.`,
    `${action} Use no more than $${capital} initially and confirm the transaction details before signing. Cost: roughly $2–8 gas. Time: 10–20 minutes.`,
    `Repeat a genuine core interaction once each week and keep a dated record of the transactions. Cost: about $1–4 per visit. Time: 5–10 minutes weekly.`,
    `Keep the position active for at least ${hold} days, then check official rewards information before deciding whether to unwind. Cost: capital remains at risk. Time: ${hold} days.`,
  ];
}

function parseSnapshot(text: string): Snapshot {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('Input is not valid JSON.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Snapshot must be a JSON object.');
  const raw = value as Record<string, unknown>;
  if (typeof raw.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.as_of)) throw new Error('Snapshot has no valid as_of date.');
  if (typeof raw.source !== 'string' || typeof raw.floor_usd !== 'number' || !Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('Snapshot is missing source, floor_usd, protocols, or watchlist.');
  }
  const protocols = raw.protocols.map((entry, i): Protocol => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Protocol ${i} is not an object.`);
    const p = entry as Record<string, unknown>;
    if (typeof p.slug !== 'string' || !p.slug || /\s/.test(p.slug) || typeof p.name !== 'string' || !p.name.trim() ||
        typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd) || p.tvl_usd < 0) {
      throw new Error(`Protocol ${i} has an invalid slug, name, or TVL.`);
    }
    return {
      slug: p.slug, name: p.name, category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  const slugs = new Set(protocols.map((p) => p.slug));
  if (slugs.size !== protocols.length) throw new Error('Snapshot protocol slugs are not unique.');
  const watchlist = raw.watchlist.filter((s): s is string => typeof s === 'string');
  for (const slug of watchlist) if (!slugs.has(slug)) throw new Error(`Watchlist slug is absent from protocols: ${slug}`);
  return { as_of: raw.as_of, source: raw.source, floor_usd: raw.floor_usd, protocols, watchlist };
}

export function buildRadar(text: string): { snapshot: Snapshot; rows: Row[]; radar: Radar } {
  const snapshot = parseSnapshot(text);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watch = new Set(snapshot.watchlist);
  const selected = new Map<string, Protocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p) selected.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (earlyCandidate(p, watch, snapshot.floor_usd)) selected.set(p.slug, p);
  }

  const rows = [...selected.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const growthPct = Math.max(MODEL.growth_min, Math.min(MODEL.growth_max, p.change_7d ?? 0));
    const growth = 1 + growthPct / 100 * MODEL.growth_weight;
    const knownAge = age ?? MODEL.unknown_age_days;
    const maturity = MODEL.maturity_floor + Math.min(knownAge, MODEL.maturity_days) /
      MODEL.maturity_days * MODEL.maturity_range;
    const category = MODEL.category[p.category ?? ''] ?? MODEL.default_category;
    const implied = Math.min(1e14, Math.max(1, Math.round(p.tvl_usd * MODEL.base * category * growth * maturity)));
    return {
      ...p, rank: 0, watchlist: watch.has(p.slug), age_days: age,
      implied_value_usd: implied,
      breakdown: {
        base: MODEL.base, category_multiplier: category,
        growth_multiplier: Math.round(growth * 10000) / 10000,
        maturity_multiplier: Math.round(maturity * 10000) / 10000,
        growth_pct: growthPct,
      },
      farm_steps: farmPlan(p, age),
    };
  }).sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));
  rows.forEach((r, i) => { r.rank = i + 1; });

  if (rows.length < 100 || rows.length > 4000) throw new Error(`Radar generated ${rows.length} rows; expected 100–4000.`);
  const covered = new Set(rows.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((slug) => !covered.has(slug));
  if (missing.length) throw new Error(`Radar omitted watchlist slugs: ${missing.join(', ')}`);
  if (rows.filter((r) => !r.watchlist).length < 60) throw new Error('Radar needs at least 60 non-watchlist discoveries.');
  for (let i = 1; i < rows.length; i++) if (rows[i]!.implied_value_usd > rows[i - 1]!.implied_value_usd) throw new Error('Implied values are not rank ordered.');
  if (rows.length > 1 && rows[0]!.implied_value_usd === rows.at(-1)!.implied_value_usd) throw new Error('All implied values are equal.');
  for (const r of rows) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) throw new Error(`Invalid value for ${r.slug}.`);
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12 || r.farm_steps.some((s) => s.trim().length < 20 || s.trim().length > 600)) {
      throw new Error(`Invalid farm plan for ${r.slug}.`);
    }
  }

  const live = snapshot.protocols.filter((p) => !preToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug))
    .slice(0, 8)
    .map((p) => ({ ...p, mcap_tvl: p.mcap_usd === null || p.tvl_usd <= 0 ? null : Math.round(p.mcap_usd / p.tvl_usd * 100) / 100 }));
  const radar: Radar = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    model: MODEL, watchlist_size: snapshot.watchlist.length,
    early_size: rows.filter((r) => !r.watchlist).length, rows, live,
  };
  return { snapshot, rows, radar };
}

export function makeDataScript(radar: Radar): string {
  return `window.__RADAR__=${JSON.stringify(radar)};\n`;
}
