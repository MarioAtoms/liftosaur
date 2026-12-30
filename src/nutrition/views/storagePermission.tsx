import { JSX, useEffect, useState } from "react";
import { useNutrition } from "./context";
import { Button, Heading, Toggle } from "./ui";

export function StoragePermission(): JSX.Element {
  const { data, saveSettings, notify } = useNutrition();
  const [kept, setKept] = useState<boolean>();
  useEffect(() => {
    navigator.storage?.persisted?.().then(setKept, () => setKept(undefined));
  }, []);
  const ask = async (): Promise<void> => {
    const granted = await navigator.storage.persist().catch(() => false);
    setKept(granted);
    if (!granted) {
      notify("The browser didn't agree yet. Installing the app usually helps. Keep saving backups.");
    }
  };
  return (
    <>
      <Heading>Keep it safe</Heading>
      <Toggle
        name="backup-reminder-toggle"
        label="Remind me to save a backup each month"
        checked={data.settings.backupReminder}
        onChange={(backupReminder) => saveSettings({ backupReminder })}
      />
      {kept === true && (
        <p className="mt-2 text-sm text-text-secondary">This browser won&apos;t clear your data to free up space.</p>
      )}
      {kept === false && (
        <div className="mt-3">
          <Button name="storage-persist" small onClick={ask}>
            Ask the browser to keep this data
          </Button>
        </div>
      )}
    </>
  );
}
