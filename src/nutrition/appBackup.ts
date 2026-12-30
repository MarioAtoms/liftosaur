import { Dialog_alert, Dialog_confirm } from "../utils/dialog";
import { NutritionLaunch_isAvailable } from "./launch";

export async function AppBackup_export(): Promise<object | undefined> {
  if (!NutritionLaunch_isAvailable()) {
    return undefined;
  }
  try {
    const transfer = await import("./appBackupTransfer");
    return await transfer.Transfer_export();
  } catch {
    Dialog_alert("Your food log didn't open, so this file holds only workouts. Save nutrition from Nutrition > More.");
    return undefined;
  }
}

export async function AppBackup_offerRestore(nutrition: unknown): Promise<void> {
  if (nutrition == null || !NutritionLaunch_isAvailable()) {
    return;
  }
  try {
    const transfer = await import("./appBackupTransfer");
    const plan = await transfer.Transfer_plan(nutrition);
    if (!plan.success) {
      Dialog_alert(`Your workouts are in. The nutrition part couldn't be read: \n${plan.errors.join("\n")}`);
      return;
    }
    const left = plan.skipped > 0 ? ` ${plan.skipped} entries can't be read and are left out.` : "";
    const agreed = await Dialog_confirm(
      `This file also has nutrition data. Add its ${plan.logs} new or newer log entries, recipes, foods and usuals? What you already have stays.${left}`
    );
    if (agreed) {
      await plan.apply();
      Dialog_alert("Nutrition is restored too");
    }
  } catch {
    Dialog_alert("Your workouts are in, but nutrition wasn't saved. Open the same file in Nutrition > More > Backup.");
  }
}
