import { INutritionDb, INutritionRaw } from "./db";
import { Seed_meta, Seed_writes } from "./seed";
import { Settings_merge } from "./settings";
import { ILogEntry, INutritionData, INutritionSettings, INutritionWrite } from "./types";

type IListener = () => void;

export interface INutritionStore {
  get: () => INutritionData | undefined;
  error: () => string | undefined;
  subscribe: (listener: IListener) => () => void;
  open(): Promise<INutritionData>;
  reload(): Promise<INutritionData>;
  commit(writes: INutritionWrite[], options?: { keepStamps: boolean }): Promise<INutritionWrite[]>;
  logOnce(
    key: string,
    entries: ILogEntry[],
    now: number
  ): Promise<{ status: "done" } | { status: "duplicate"; entryIds: string[] }>;
  forgetAction(key: string): Promise<void>;
  updateSettings(change: Partial<INutritionSettings>): Promise<INutritionWrite[]>;
  db: INutritionDb;
}

export interface INutritionChannel {
  post(): void;
  listen(listener: IListener): void;
}

export function Store_fromRaw(raw: INutritionRaw): INutritionData {
  return {
    ...(raw as unknown as INutritionData),
    settings: Settings_merge(raw.settings.settings),
    meta: Seed_meta(raw.meta.meta),
  };
}

// An import merges by these stamps, so every change a person makes needs one.
function stamped(write: INutritionWrite, now: number): INutritionWrite {
  if (write.keepStamp || write.store === "meta" || typeof write.value !== "object" || write.value == null) {
    return write;
  }
  return { ...write, value: { ...write.value, updatedAt: now } };
}

function lookup(data: INutritionData, write: INutritionWrite): unknown {
  if (write.store === "settings" || write.store === "meta") {
    return data[write.store];
  }
  return (data[write.store] as Record<string, unknown>)[write.key];
}

export function Store_apply(data: INutritionData, writes: INutritionWrite[]): INutritionData {
  const next = { ...data } as INutritionData;
  for (const write of writes) {
    if (write.store === "settings") {
      next.settings = Settings_merge(write.value);
      continue;
    }
    if (write.store === "meta") {
      next.meta = Seed_meta(write.value);
      continue;
    }
    const table = { ...(next[write.store] as Record<string, unknown>) };
    if (write.value === undefined) {
      delete table[write.key];
    } else {
      table[write.key] = write.value;
    }
    Object.assign(next, { [write.store]: table });
  }
  return next;
}

export function Store_create(db: INutritionDb, channel?: INutritionChannel): INutritionStore {
  let data: INutritionData | undefined;
  let failure: string | undefined;
  let opening: Promise<INutritionData> | undefined;
  const listeners = new Set<IListener>();
  const saving = new Set<INutritionWrite[]>();
  let revision = 0;

  function publish(next: INutritionData): INutritionData {
    data = next;
    failure = undefined;
    listeners.forEach((listener) => listener());
    return next;
  }

  function fail(error: unknown): void {
    const detail = error instanceof Error ? error.message : String(error);
    failure = `Your phone didn't save that. ${detail}`;
    listeners.forEach((listener) => listener());
  }

  // A load that overlaps a save can miss it, so it reads again and keeps what is still being saved.
  async function reload(): Promise<INutritionData> {
    const before = revision;
    const loaded = Store_fromRaw(await db.load());
    if (before !== revision) {
      return reload();
    }
    return publish([...saving].reduce(Store_apply, loaded));
  }

  channel?.listen(() => {
    if (data != null) {
      reload().catch(fail);
    }
  });

  const store: INutritionStore = {
    db,
    get: () => data,
    error: () => failure,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open: () => {
      if (data != null) {
        return Promise.resolve(data);
      }
      opening =
        opening ??
        db
          .seed(Seed_writes)
          .then(reload)
          .catch((error) => {
            opening = undefined;
            fail(error);
            throw error;
          });
      return opening;
    },
    reload,
    commit: async (changes, options) => {
      const before = data ?? (await store.open());
      const now = Date.now();
      const writes = options?.keepStamps ? changes : changes.map((write) => stamped(write, now));
      const undo = writes.map((write) => ({ ...write, value: lookup(before, write), keepStamp: true })).reverse();
      revision += 1;
      saving.add(writes);
      publish(Store_apply(before, writes));
      try {
        await db.write(writes);
        revision += 1;
        saving.delete(writes);
      } catch (error) {
        revision += 1;
        saving.delete(writes);
        await reload().catch(() => undefined);
        fail(error);
        throw error;
      }
      channel?.post();
      return undo;
    },
    logOnce: async (key, logged, now) => {
      const before = await store.open();
      const entries = logged.map((entry) => ({ ...entry, updatedAt: now }));
      revision += 1;
      try {
        const result = await db.logOnce(key, entries, before.settings.duplicateMs, now);
        if (result.status === "duplicate") {
          await reload();
          return { status: "duplicate", entryIds: result.entryIds };
        }
      } catch (error) {
        fail(error);
        throw error;
      }
      const writes = entries.map((entry): INutritionWrite => ({ store: "logs", key: entry.id, value: entry }));
      revision += 1;
      publish(Store_apply(data ?? before, writes));
      channel?.post();
      return { status: "done" };
    },
    forgetAction: (key) => db.forgetAction(key),
    updateSettings: async (change) => {
      const current = (data ?? (await store.open())).settings;
      return store.commit([{ store: "settings", key: "settings", value: { ...current, ...change } }]);
    },
  };
  return store;
}

export function Store_broadcastChannel(): INutritionChannel | undefined {
  if (typeof BroadcastChannel === "undefined") {
    return undefined;
  }
  const channel = new BroadcastChannel("strength-honor-nutrition");
  return {
    post: () => channel.postMessage("changed"),
    listen: (listener) => {
      channel.onmessage = () => listener();
    },
  };
}
