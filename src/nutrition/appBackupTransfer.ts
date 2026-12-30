import { Backup_export, Backup_planMerge, Backup_validate } from "./backup";
import { Session_store } from "./session";
import { INutritionStore } from "./store";

export type ITransferPlan =
  | { success: true; logs: number; apply: () => Promise<void> }
  | { success: false; errors: string[] };

export async function Transfer_export(store: INutritionStore = Session_store()): Promise<object> {
  const now = Date.now();
  await store.updateSettings({ lastBackupAt: now });
  return Backup_export(await store.open(), now);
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
    apply: async () => {
      await store.commit(plan.writes, { keepStamps: true });
    },
  };
}
