import { JSX, useState } from "react";
import { Backup_planMerge, Backup_planReplace, Backup_wantsSettings, IBackupTable, INutritionBackup } from "../backup";
import { useNutrition } from "./context";
import { Problems } from "./problems";
import { Button, Notice, Sheet, Stack, Toggle } from "./ui";

const LABELS: Record<IBackupTable, string> = {
  recipes: "Recipes",
  foods: "Foods",
  meals: "Usuals",
  logs: "Log entries",
  days: "Day settings",
  tags: "NFC tags",
  grocery: "Grocery lists",
  plan: "Planned meals",
};

export function ImportPreview(props: {
  backup: INutritionBackup;
  skipped: string[];
  onBackup: () => Promise<void>;
  onClose: () => void;
}): JSX.Element {
  const { data, save } = useNutrition();
  const [replacing, setReplacing] = useState(false);
  const [backedUp, setBackedUp] = useState(false);
  const [withSettings, setWithSettings] = useState(() => Backup_wantsSettings(data, props.backup));
  const hasSettings = props.backup.data.settings != null;
  const plan = replacing ? Backup_planReplace(data, props.backup) : Backup_planMerge(data, props.backup, withSettings);
  const rows = (Object.entries(plan.counts) as [IBackupTable, (typeof plan.counts)[IBackupTable]][])
    .map(([table, count]) => {
      const parts = [
        count.added > 0 ? `${count.added} new` : "",
        count.updated > 0 ? `${count.updated} ${replacing ? "replaced" : "updated"}` : "",
        count.removed > 0 ? `${count.removed} removed` : "",
        count.same > 0 ? `${count.same} already here` : "",
      ].filter(Boolean);
      return { table, text: parts.join(", ") };
    })
    .filter((row) => row.text !== "");
  const submit = async (): Promise<void> => {
    if (
      await save(plan.writes, replacing ? "Replaced your nutrition data" : "Imported the file", { keepStamps: true })
    ) {
      props.onClose();
    }
  };
  return (
    <Sheet
      title={replacing ? "Replace everything?" : "Import this file?"}
      name="import-preview"
      onClose={props.onClose}
    >
      <Stack>
        {replacing && (
          <Notice tone="warning">
            This removes nutrition data on this device that isn&apos;t in the file. Your workouts don&apos;t change.
            Save a backup first.
          </Notice>
        )}
        <dl>
          {rows.map((row) => (
            <div key={row.table} className="flex justify-between border-b border-border-neutral py-2 text-sm">
              <dt>{LABELS[row.table]}</dt>
              <dd className="font-semibold">{row.text}</dd>
            </div>
          ))}
        </dl>
        <Problems problems={props.skipped} />
        {rows.length === 0 && <p className="text-sm">There is nothing in this file to import.</p>}
        {!replacing ? (
          <>
            {hasSettings && (
              <Toggle
                name="import-settings"
                label="Use the targets and settings in this file"
                hint="Turn this off to keep the ones on this device"
                checked={withSettings}
                onChange={setWithSettings}
              />
            )}
            <Button name="import-merge" kind="primary" wide disabled={rows.length === 0} onClick={submit}>
              Import and keep what I have
            </Button>
            {!props.backup.single && (
              <Button name="import-replace-start" kind="quiet" wide onClick={() => setReplacing(true)}>
                Replace everything instead
              </Button>
            )}
          </>
        ) : (
          <>
            <Button
              name="import-backup-first"
              kind={backedUp ? "secondary" : "primary"}
              wide
              onClick={async () => {
                await props.onBackup();
                setBackedUp(true);
              }}
            >
              {backedUp ? "Backup saved" : "Save a backup first"}
            </Button>
            <Button name="import-replace" kind="danger" wide onClick={submit}>
              {backedUp ? "Replace my nutrition data" : "Replace without a backup"}
            </Button>
            <Button name="import-replace-cancel" kind="quiet" wide onClick={() => setReplacing(false)}>
              Go back
            </Button>
          </>
        )}
      </Stack>
    </Sheet>
  );
}
