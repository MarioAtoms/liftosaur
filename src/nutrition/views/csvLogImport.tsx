import { JSX, useMemo } from "react";
import { Csv_importLogs } from "../csv";
import { Nutrients_formatWithUnit } from "../nutrients";
import { INutritionWrite } from "../types";
import { useNutrition } from "./context";
import { Problems } from "./problems";
import { Button, Sheet, Stack } from "./ui";

export function CsvLogImport(props: { text: string; onClose: () => void }): JSX.Element {
  const { data, save, newId } = useNutrition();
  const result = useMemo(() => Csv_importLogs(props.text, data.settings.sections, newId), [props.text]);
  const fresh = result.items.filter((entry) => data.logs[entry.id] == null);
  const known = result.items.length - fresh.length;
  const submit = async (): Promise<void> => {
    const writes = fresh.map((entry): INutritionWrite => ({ store: "logs", key: entry.id, value: entry }));
    if (await save(writes, `Imported ${fresh.length} entries`)) {
      props.onClose();
    }
  };
  return (
    <Sheet title="Import food log" name="csv-logs-preview" onClose={props.onClose}>
      <Stack>
        <p className="text-sm">
          {fresh.length} new {fresh.length === 1 ? "entry" : "entries"}
          {known > 0 ? `, ${known} already here` : ""}
        </p>
        <ul>
          {fresh.slice(0, 5).map((entry) => (
            <li key={entry.id} className="border-b border-border-neutral py-2 text-sm">
              {entry.date} · {entry.name} · {Nutrients_formatWithUnit(entry, "protein")} protein
            </li>
          ))}
        </ul>
        <Problems problems={result.problems} />
        <Button name="csv-logs-import" kind="primary" wide disabled={fresh.length === 0} onClick={submit}>
          Import {fresh.length}
        </Button>
      </Stack>
    </Sheet>
  );
}
