import { IFood } from "./types";
import { INutritionDb } from "./db";

type IListener = () => void;

let foods: IFood[] = [];
let loading: Promise<void> | undefined;
const listeners = new Set<IListener>();

export function Library_get(): IFood[] {
  return foods;
}

export function Library_subscribe(listener: IListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function Library_load(db: INutritionDb, again: boolean = false): Promise<void> {
  if (again || loading == null) {
    loading = db.libraryAll().then(
      (rows) => {
        foods = rows as IFood[];
        listeners.forEach((listener) => listener());
      },
      () => {
        loading = undefined;
      }
    );
  }
  return loading;
}

export async function Library_add(db: INutritionDb, added: IFood[]): Promise<void> {
  await db.libraryPut(added);
  await Library_load(db, true);
}

export async function Library_clear(db: INutritionDb): Promise<void> {
  await db.libraryClear();
  await Library_load(db, true);
}
