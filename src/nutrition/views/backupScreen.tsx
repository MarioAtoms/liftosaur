import { JSX, useState } from "react";
import { Backup_export, Backup_read, Backup_summary, INutritionBackup } from "../backup";
import { Csv_exportLogs } from "../csv";
import { LocalDay_of } from "../localDay";
import { useNutrition } from "./context";
import { CsvFoodImport } from "./csvFoodImport";
import { CsvLogImport } from "./csvLogImport";
import { FileButton } from "./fileButton";
import { File_download } from "./files";
import { ImportPreview } from "./importPreview";
import { StoragePermission } from "./storagePermission";
import { Button, Heading, Notice, Stack } from "./ui";

export function BackupScreen(): JSX.Element {
  const { data, host, saveSettings } = useNutrition();
  const [errors, setErrors] = useState<string[]>([]);
  const [read, setRead] = useState<{ backup: INutritionBackup; skipped: string[] }>();
  const [csv, setCsv] = useState<{ type: "logs" | "foods"; text: string }>();
  const today = LocalDay_of(Date.now());
  const stamp = today.replace(/-/g, "");
  const dates = Object.values(data.logs)
    .map((entry) => entry.date)
    .sort();
  const saveBackup = async (): Promise<void> => {
    File_download(`nutrition-${stamp}.json`, JSON.stringify(Backup_export(data, Date.now()), null, 2));
    await saveSettings({ lastBackupAt: Date.now() });
  };
  const saveSummary = (): void => {
    const summary = Backup_summary(
      data,
      dates[0] ?? today,
      dates[dates.length - 1] ?? today,
      host.workoutDays,
      Date.now()
    );
    File_download(`nutrition-summary-${stamp}.json`, JSON.stringify(summary, null, 2));
  };
  const readBackup = (text: string): void => {
    const result = Backup_read(text);
    setRead(result.success ? result : undefined);
    setErrors(result.success ? [] : result.errors);
  };
  return (
    <div className="pb-8" data-testid="backup-screen">
      <Heading>Save</Heading>
      <Stack>
        <Button name="backup-save" kind="primary" wide onClick={saveBackup}>
          Save a nutrition backup
        </Button>
        <p className="text-xs text-text-secondary">
          Holds recipes, versions, favorites, foods, usuals, your log, plans, grocery list, tags and settings.
          {data.settings.lastBackupAt != null
            ? ` Last saved ${new Date(data.settings.lastBackupAt).toLocaleDateString()}.`
            : ""}
        </p>
        <Button
          name="backup-csv"
          onClick={() =>
            File_download(
              `food-log-${stamp}.csv`,
              Csv_exportLogs(Object.values(data.logs), data.settings.sections),
              "text/csv"
            )
          }
        >
          Save the food log as CSV
        </Button>
        <Button name="backup-summary" onClick={saveSummary}>
          Save daily totals for another app
        </Button>
      </Stack>
      <Heading>Open</Heading>
      <Stack>
        <FileButton name="backup-open" accept=".json,application/json" onText={readBackup} onError={setErrors}>
          Open a backup or recipe file
        </FileButton>
        <FileButton
          name="csv-logs-open"
          accept=".csv,text/csv"
          onText={(text) => setCsv({ type: "logs", text })}
          onError={setErrors}
        >
          Open a food log CSV
        </FileButton>
        <FileButton
          name="csv-foods-open"
          accept=".csv,text/csv"
          onText={(text) => setCsv({ type: "foods", text })}
          onError={setErrors}
        >
          Open a CSV of your own foods
        </FileButton>
        <p className="text-xs text-text-secondary">You see what will change before anything is saved.</p>
        {errors.length > 0 && (
          <Notice name="import-errors" tone="error">
            <p>Nothing was imported.</p>
            <ul>
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </Notice>
        )}
      </Stack>
      <StoragePermission />
      {read != null && <ImportPreview {...read} onBackup={saveBackup} onClose={() => setRead(undefined)} />}
      {csv?.type === "logs" && <CsvLogImport text={csv.text} onClose={() => setCsv(undefined)} />}
      {csv?.type === "foods" && <CsvFoodImport text={csv.text} onClose={() => setCsv(undefined)} />}
    </div>
  );
}
