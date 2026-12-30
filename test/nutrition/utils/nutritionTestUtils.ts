import { IActionStamp, INutritionDb, INutritionRaw, NutritionDb_empty } from "../../../src/nutrition/db";
import { INdefReader, INdefReadingEvent } from "../../../src/nutrition/nfc";
import { INutritionStore, Store_create } from "../../../src/nutrition/store";
import { IFood, INutritionData, INutritionWrite, IRecipe } from "../../../src/nutrition/types";

export interface IMemoryDb extends INutritionDb {
  raw: INutritionRaw;
  failNextWrite: boolean;
}

export function memoryDb(raw: INutritionRaw = NutritionDb_empty()): IMemoryDb {
  const actions: Record<string, IActionStamp> = {};
  let library: Record<string, unknown> = {};
  const put = (writes: INutritionWrite[]): void => {
    for (const { store, key, value } of writes) {
      if (value === undefined) {
        delete raw[store][key];
      } else {
        raw[store][key] = JSON.parse(JSON.stringify(value));
      }
    }
  };
  const db: IMemoryDb = {
    raw,
    failNextWrite: false,
    load: async () => JSON.parse(JSON.stringify(raw)),
    write: async (writes) => {
      if (db.failNextWrite) {
        db.failNextWrite = false;
        throw new Error("Storage is full");
      }
      put(writes);
    },
    seed: async (build) => put(build(raw.meta.meta)),
    logOnce: async (key, entries, windowMs, now) => {
      const stamp = actions[key];
      if (stamp != null && Math.abs(now - stamp.at) < windowMs && raw.logs[stamp.entryIds[0]] != null) {
        return { status: "duplicate", entryIds: stamp.entryIds, at: stamp.at };
      }
      put(entries.map((entry) => ({ store: "logs", key: entry.id, value: entry })));
      actions[key] = { at: now, entryIds: entries.map((entry) => entry.id) };
      return { status: "done" };
    },
    forgetAction: async (key) => {
      delete actions[key];
    },
    libraryAll: async () => Object.values(library),
    libraryPut: async (foods) => foods.forEach((item) => (library[item.id] = item)),
    libraryClear: async () => {
      library = {};
    },
  };
  return db;
}

export function counter(prefix: string = "id"): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `${prefix}-${next}`;
  };
}

export async function seededStore(): Promise<{ store: INutritionStore; db: IMemoryDb; data: INutritionData }> {
  const db = memoryDb();
  const store = Store_create(db);
  return { store, db, data: await store.open() };
}

export function food(id: string, nutrients: IFood["nutrients"], extra: Partial<IFood> = {}): IFood {
  return { id, name: id, source: "test", origin: "custom", nutrients, ...extra };
}

export function recipe(id: string, extra: Partial<IRecipe> = {}): IRecipe {
  return {
    id,
    name: id,
    cuisine: "Test",
    mealTypes: ["lunch"],
    servings: 2,
    time: "10 min",
    timeMinutes: 10,
    ingredients: [],
    steps: [],
    notes: "",
    tags: [],
    ...extra,
  };
}

export function nfcEvent(url: string, recordType: string = "url"): INdefReadingEvent {
  return { message: { records: [{ recordType, data: new DataView(new TextEncoder().encode(url).buffer) }] } };
}

export class FakeNdefReader implements INdefReader {
  public static tag: string | undefined;
  public static written: string[] = [];
  public static scanError: Error | undefined;
  public static writeError: Error | undefined;
  public static corrupt: boolean = false;
  private readonly listeners: Record<string, ((event: unknown) => void)[]> = {};

  public static reset(): void {
    FakeNdefReader.tag = undefined;
    FakeNdefReader.written = [];
    FakeNdefReader.scanError = undefined;
    FakeNdefReader.writeError = undefined;
    FakeNdefReader.corrupt = false;
  }

  public async scan(): Promise<void> {
    if (FakeNdefReader.scanError != null) {
      throw FakeNdefReader.scanError;
    }
    if (FakeNdefReader.tag != null) {
      const url = FakeNdefReader.tag;
      setTimeout(() => (this.listeners.reading ?? []).forEach((listener) => listener(nfcEvent(url))), 0);
    }
  }

  public async write(message: { records: { recordType: string; data?: unknown }[] }): Promise<void> {
    if (FakeNdefReader.writeError != null) {
      throw FakeNdefReader.writeError;
    }
    const url = String(message.records[0].data);
    FakeNdefReader.written.push(url);
    FakeNdefReader.tag = FakeNdefReader.corrupt ? "https://example.com/other" : url;
  }

  public addEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners[type] = [...(this.listeners[type] ?? []), listener];
  }

  public removeEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners[type] = (this.listeners[type] ?? []).filter((candidate) => candidate !== listener);
  }
}

export function namedError(name: string, message: string = ""): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}
