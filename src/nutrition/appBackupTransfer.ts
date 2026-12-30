import { Backup_export, Backup_planMerge, Backup_validate } from "./backup";
import { Session_store } from "./session";
import { INutritionStore } from "./store";

export type ITransferPlan =
  | { success: true; logs: number; skipped: number; apply: () => Promise<void> }
  | { success: false; errors: string[] };

const OPEN_LIMIT_MS = 8000;

function inTime<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The food log took too long to open")), OPEN_LIMIT_MS);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export async function Transfer_export(store: INutritionStore = Session_store()): Promise<object> {
  const now = Date.now();
  const backup = Backup_export(await inTime(store.open()), now);
  store.updateSettings({ lastBackupAt: now }).catch(() => undefined);
  return backup;
}

export async function Transfer_plan(
  nutrition: unknown,
  store: INutritionStore = Session_store()
): Promise<ITransferPlan> {
  const read = Backup_validate(nutrition);
  if (!read.success) {
    return { success: false, errors: read.errors };
  }
  const plan = Backup_planMerge(await store.open(), read.backup);
  return {
    success: true,
    logs: plan.counts.logs.added + plan.counts.logs.updated,
    skipped: read.skipped.length,
    apply: async () => {
      await store.commit(plan.writes, { keepStamps: true });
    },
  };
}
