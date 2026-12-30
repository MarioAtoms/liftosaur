import { ILogEntry, INutritionStoreName, INutritionWrite } from "./types";

export const NUTRITION_DB_NAME = "strength-honor-nutrition";
const DB_VERSION = 1;

export const NUTRITION_STORES: INutritionStoreName[] = [
  "recipes",
  "foods",
  "meals",
  "logs",
  "days",
  "tags",
  "grocery",
  "plan",
  "settings",
  "meta",
];

export type INutritionRaw = Record<INutritionStoreName, Record<string, unknown>>;

export interface IActionStamp {
  at: number;
  entryIds: string[];
}

export function Once_isRepeat(stamp: IActionStamp | undefined, now: number, windowMs: number): stamp is IActionStamp {
  return stamp != null && Math.abs(now - stamp.at) < windowMs;
}

export type IOnceResult = { status: "done" } | { status: "duplicate"; entryIds: string[]; at: number };

export interface INutritionDb {
  load(): Promise<INutritionRaw>;
  write(writes: INutritionWrite[]): Promise<void>;
  seed(build: (meta: unknown) => INutritionWrite[]): Promise<void>;
  logOnce(key: string, entries: ILogEntry[], windowMs: number, now: number): Promise<IOnceResult>;
  forgetAction(key: string): Promise<void>;
  libraryAll(): Promise<unknown[]>;
  libraryPut(foods: { id: string }[]): Promise<void>;
  libraryClear(): Promise<void>;
}

export function NutritionDb_empty(): INutritionRaw {
  return Object.fromEntries(NUTRITION_STORES.map((name) => [name, {}])) as INutritionRaw;
}

function open(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(NUTRITION_DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of [...NUTRITION_STORES, "actions", "library"]) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name);
        }
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not open the nutrition database"));
    request.onblocked = () => reject(new Error("Another window is holding the nutrition database open"));
  });
}

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save"));
    transaction.onabort = () => reject(transaction.error ?? new Error("Saving was stopped"));
  });
}

function put(transaction: IDBTransaction, writes: INutritionWrite[]): void {
  for (const { store, key, value } of writes) {
    const objectStore = transaction.objectStore(store);
    if (value === undefined) {
      objectStore.delete(key);
    } else {
      objectStore.put(value, key);
    }
  }
}

export function NutritionDb_indexedDb(factory: IDBFactory): INutritionDb {
  let connection: Promise<IDBDatabase> | undefined;

  async function run<T>(stores: string[], mode: IDBTransactionMode, body: (tx: IDBTransaction) => () => T): Promise<T> {
    connection = connection ?? open(factory);
    let transaction: IDBTransaction;
    try {
      transaction = (await connection).transaction(stores, mode, { durability: "strict" });
    } catch {
      connection = open(factory);
      transaction = (
        await connection.catch((error) => {
          connection = undefined;
          throw error;
        })
      ).transaction(stores, mode);
    }
    const done = finished(transaction);
    const result = body(transaction);
    await done;
    return result();
  }

  return {
    load: () =>
      run(NUTRITION_STORES, "readonly", (tx) => {
        const raw = NutritionDb_empty();
        for (const name of NUTRITION_STORES) {
          const store = tx.objectStore(name);
          const keys = store.getAllKeys();
          const values = store.getAll();
          values.onsuccess = () => {
            keys.result.forEach((key, index) => {
              raw[name][String(key)] = values.result[index];
            });
          };
        }
        return () => raw;
      }),
    write: (writes) =>
      writes.length === 0
        ? Promise.resolve()
        : run([...new Set(writes.map((write) => write.store))], "readwrite", (tx) => {
            put(tx, writes);
            return () => undefined;
          }),
    seed: (build) =>
      run(NUTRITION_STORES, "readwrite", (tx) => {
        const meta = tx.objectStore("meta").get("meta");
        meta.onsuccess = () => put(tx, build(meta.result));
        return () => undefined;
      }),
    logOnce: (key, entries, windowMs, now) =>
      run(["logs", "actions"], "readwrite", (tx) => {
        let result: IOnceResult = { status: "done" };
        const actions = tx.objectStore("actions");
        const previous = actions.get(key);
        const save = (): void => {
          put(
            tx,
            entries.map((entry) => ({ store: "logs", key: entry.id, value: entry }))
          );
          actions.put({ at: now, entryIds: entries.map((entry) => entry.id) }, key);
        };
        previous.onsuccess = () => {
          const stamp = previous.result as IActionStamp | undefined;
          if (!Once_isRepeat(stamp, now, windowMs)) {
            save();
            return;
          }
          const survivor = tx.objectStore("logs").getKey(stamp.entryIds[0] ?? "");
          survivor.onsuccess = () => {
            if (survivor.result === undefined) {
              save();
            } else {
              result = { status: "duplicate", entryIds: stamp.entryIds, at: stamp.at };
            }
          };
        };
        return () => result;
      }),
    forgetAction: (key) =>
      run(["actions"], "readwrite", (tx) => {
        tx.objectStore("actions").delete(key);
        return () => undefined;
      }),
    libraryAll: () =>
      run(["library"], "readonly", (tx) => {
        const values = tx.objectStore("library").getAll();
        return () => values.result;
      }),
    libraryPut: (foods) =>
      run(["library"], "readwrite", (tx) => {
        const store = tx.objectStore("library");
        foods.forEach((food) => store.put(food, food.id));
        return () => undefined;
      }),
    libraryClear: () =>
      run(["library"], "readwrite", (tx) => {
        tx.objectStore("library").clear();
        return () => undefined;
      }),
  };
}
