import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createInitialDemoStore, type DemoStore } from "@/lib/demo-data";

interface CachedStore {
  mtimeMs: number;
  data: DemoStore;
}

const KV_STORE_KEY = "job_portal:floor_v1";

const CAS_LUA_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
if (not cur and ARGV[1] == '') or (cur == ARGV[1]) then
  redis.call('SET', KEYS[1], ARGV[2])
  return 'OK'
end
return 'CONFLICT'
`;

const globalForLocalStore = globalThis as unknown as {
  __jobPortalStoreCache?: Map<string, CachedStore>;
  __jobPortalMemoryFallback?: DemoStore;
};

function getCacheMap(): Map<string, CachedStore> {
  if (!globalForLocalStore.__jobPortalStoreCache) {
    globalForLocalStore.__jobPortalStoreCache = new Map();
  }
  return globalForLocalStore.__jobPortalStoreCache;
}

export function getKvConfig(): { url: string; token: string } | null {
  if (process.env.JOB_PORTAL_DATA_FILE?.trim()) return null;
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").trim().replace(/\/+$/, "");
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isKvStoreConfigured(): boolean {
  return Boolean(getKvConfig());
}

export function getLocalStorePath(): string {
  const custom = process.env.JOB_PORTAL_DATA_FILE?.trim();
  if (custom) return path.resolve(custom);
  return path.join(process.cwd(), ".data", "portal-store.json");
}

function getFallbackStorePath(): string {
  return path.join("/tmp", "job-portal-data", "portal-store.json");
}

function cloneStore(store: DemoStore): DemoStore {
  return structuredClone(store);
}

function writeStoreAtomic(filePath: string, store: DemoStore): number {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(dir, `.portal-store.${process.pid}.${crypto.randomUUID().slice(0, 8)}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
  return fs.statSync(filePath).mtimeMs;
}

function resolveWritableStorePath(): string | null {
  const primary = getLocalStorePath();
  try {
    fs.mkdirSync(path.dirname(primary), { recursive: true });
    return primary;
  } catch {
    const tmp = getFallbackStorePath();
    try {
      fs.mkdirSync(path.dirname(tmp), { recursive: true });
      return tmp;
    } catch {
      return null;
    }
  }
}

function ensureNormalizedStore(raw: DemoStore): DemoStore {
  const defaults = createInitialDemoStore();
  return {
    ...defaults,
    ...raw,
    savedJobIds: Array.isArray(raw.savedJobIds) ? raw.savedJobIds : defaults.savedJobIds,
    externalClicks: Array.isArray(raw.externalClicks) ? raw.externalClicks : [],
    consents: Array.isArray(raw.consents) ? raw.consents : defaults.consents,
    accountProfiles: raw.accountProfiles && typeof raw.accountProfiles === "object" ? raw.accountProfiles : defaults.accountProfiles,
    verifications: Array.isArray(raw.verifications) ? raw.verifications : defaults.verifications,
  };
}

async function kvCommand<T = unknown>(command: unknown[]): Promise<T> {
  const kv = getKvConfig();
  if (!kv) throw new Error("KV store is not configured.");
  const res = await fetch(kv.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${kv.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`KV store request failed (${res.status}).`);
  }
  const json = (await res.json()) as { result?: T; error?: string };
  if (json.error) throw new Error(json.error);
  return json.result as T;
}

async function readKvStoreWithRaw(): Promise<{ raw: string; store: DemoStore }> {
  const raw = await kvCommand<string | null>(["GET", KV_STORE_KEY]);
  if (!raw) {
    const initial = createInitialDemoStore();
    const serialized = JSON.stringify(initial);
    await kvCommand(["SET", KV_STORE_KEY, serialized, "NX"]);
    const confirmed = (await kvCommand<string | null>(["GET", KV_STORE_KEY])) || serialized;
    return {
      raw: confirmed,
      store: ensureNormalizedStore(JSON.parse(confirmed) as DemoStore),
    };
  }
  return {
    raw,
    store: ensureNormalizedStore(JSON.parse(raw) as DemoStore),
  };
}

/**
 * Reads persisted floor state from Upstash Redis (when configured on Vercel) or local disk (`.data/portal-store.json`).
 */
export async function readLocalStore(): Promise<DemoStore> {
  if (isKvStoreConfigured()) {
    const { store } = await readKvStoreWithRaw();
    return cloneStore(store);
  }

  const targetPath = resolveWritableStorePath();
  if (!targetPath) {
    if (!globalForLocalStore.__jobPortalMemoryFallback) {
      globalForLocalStore.__jobPortalMemoryFallback = createInitialDemoStore();
    }
    return cloneStore(globalForLocalStore.__jobPortalMemoryFallback);
  }

  const cache = getCacheMap();
  try {
    if (fs.existsSync(targetPath)) {
      const stat = fs.statSync(targetPath);
      const cached = cache.get(targetPath);
      if (cached && cached.mtimeMs === stat.mtimeMs) {
        return cloneStore(cached.data);
      }
      const parsed = ensureNormalizedStore(JSON.parse(fs.readFileSync(targetPath, "utf8")) as DemoStore);
      cache.set(targetPath, { mtimeMs: stat.mtimeMs, data: parsed });
      return cloneStore(parsed);
    }

    const initial = createInitialDemoStore();
    const mtimeMs = writeStoreAtomic(targetPath, initial);
    cache.set(targetPath, { mtimeMs, data: initial });
    return cloneStore(initial);
  } catch {
    if (!globalForLocalStore.__jobPortalMemoryFallback) {
      globalForLocalStore.__jobPortalMemoryFallback = createInitialDemoStore();
    }
    return cloneStore(globalForLocalStore.__jobPortalMemoryFallback);
  }
}

/**
 * Applies a synchronous mutation atomically to Upstash Redis (CAS loop) or local JSON disk store.
 */
export async function mutateLocalStore<T>(mutator: (store: DemoStore) => T): Promise<T> {
  if (isKvStoreConfigured()) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { raw, store } = await readKvStoreWithRaw();
      const result = mutator(store);
      const nextRaw = JSON.stringify(store);
      const cas = await kvCommand<string>(["EVAL", CAS_LUA_SCRIPT, "1", KV_STORE_KEY, raw, nextRaw]);
      if (cas === "OK") {
        return result;
      }
    }
    throw new Error("Concurrent write conflict on floor store. Please retry.");
  }

  const store = await readLocalStore();
  const result = mutator(store);
  const targetPath = resolveWritableStorePath();

  if (!targetPath) {
    globalForLocalStore.__jobPortalMemoryFallback = store;
    return result;
  }

  try {
    const mtimeMs = writeStoreAtomic(targetPath, store);
    getCacheMap().set(targetPath, { mtimeMs, data: cloneStore(store) });
  } catch {
    globalForLocalStore.__jobPortalMemoryFallback = store;
  }
  return result;
}

export function resolveLocalSeekerId(store: DemoStore, userId?: string | null): string {
  if (!userId || userId === "demo-user") return store.demoSeekerId;
  return userId;
}
