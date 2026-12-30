import { FocusEvent, JSX, useState } from "react";
import { Amount_parse } from "../amounts";
import { NUTRIENT_LABELS } from "../nutrients";
import { ISettingsGroup, Settings_resetGroup } from "../settings";
import { INutritionSettings, NUTRIENT_KEYS } from "../types";
import { useNutrition } from "./context";
import { SectionEditor } from "./sectionEditor";
import { SavedField } from "./savedField";
import { Heading, NumberField, Row, Select, Stack, Toggle } from "./ui";

export function PreferencesScreen(): JSX.Element {
  const { data, saveSettings } = useNutrition();
  const { settings } = data;
  return (
    <div className="pb-8" data-testid="preferences-screen">
      <Heading>Around the app</Heading>
      <Toggle
        name="pref-nav"
        label="Show Nutrition in the bottom bar"
        hint="You can always open it from Settings"
        checked={settings.showInNav}
        onChange={(showInNav) => saveSettings({ showInNav })}
      />
      <Toggle
        name="pref-home"
        label="Show protein on Home"
        checked={settings.showOnHome}
        onChange={(showOnHome) => saveSettings({ showOnHome })}
      />
      <Toggle
        name="pref-nudge"
        label="Suggest protein after a workout"
        hint="Shows one-tap choices on the finish screen"
        checked={settings.workoutNudge}
        onChange={(workoutNudge) => saveSettings({ workoutNudge })}
      />
      <Heading right={<Reset group="dashboard" />}>Look</Heading>
      <Stack>
        <Row>
          <Select
            label="Theme"
            name="pref-theme"
            value={settings.theme}
            options={[
              ["app", "Same as the app"],
              ["light", "Light"],
              ["dark", "Dark"],
            ]}
            onChange={(theme) => saveSettings({ theme: theme as INutritionSettings["theme"] })}
          />
          <Select
            label="Units"
            name="pref-units"
            value={settings.units}
            options={[
              ["us", "Cups and ounces"],
              ["metric", "Grams and milliliters"],
            ]}
            onChange={(units) => saveSettings({ units: units as INutritionSettings["units"] })}
          />
        </Row>
        <Select
          label="Nutrition opens on"
          name="pref-start"
          value={settings.startScreen}
          options={[
            ["today", "Today"],
            ["recipes", "Recipes"],
            ["grocery", "Grocery"],
          ]}
          onChange={(startScreen) => saveSettings({ startScreen: startScreen as INutritionSettings["startScreen"] })}
        />
      </Stack>
      <Toggle
        name="pref-usuals"
        label="Show usuals on Today"
        checked={settings.showUsuals}
        onChange={(showUsuals) => saveSettings({ showUsuals })}
      />
      <Toggle
        name="pref-suggestions"
        label="Suggest what fits the rest of the day"
        checked={settings.showSuggestions}
        onChange={(showSuggestions) => saveSettings({ showSuggestions })}
      />
      {NUTRIENT_KEYS.filter((key) => key !== "protein").map((key) => (
        <Toggle
          key={key}
          name={`pref-nutrient-${key}`}
          label={`Show ${NUTRIENT_LABELS[key].toLowerCase()} on Today`}
          checked={settings.visibleNutrients.includes(key)}
          onChange={(on) =>
            saveSettings({
              visibleNutrients: NUTRIENT_KEYS.filter((row) =>
                row === key ? on : settings.visibleNutrients.includes(row)
              ),
            })
          }
        />
      ))}
      <Heading>Meals of the day</Heading>
      <SectionEditor />
      <Heading right={<Reset group="logging" />}>Logging</Heading>
      <LoggingPreferences key={`${settings.confirmMs}-${settings.duplicateMs}`} />
      <Heading right={<Reset group="recipes" />}>Recipes</Heading>
      <Toggle
        name="pref-awake"
        label="Keep the screen on while cooking"
        checked={settings.keepAwake}
        onChange={(keepAwake) => saveSettings({ keepAwake })}
      />
      <Heading right={<Reset group="grocery" />}>Grocery</Heading>
      <p className="text-sm text-text-secondary">
        Department order, item departments and staples are set on the grocery list. Reset puts them back.
      </p>
      <Heading right={<Reset group="checkIn" />}>Check-in link</Heading>
      <CheckInPreferences />
    </div>
  );
}

function Reset(props: { group: ISettingsGroup }): JSX.Element {
  const { data, saveSettings } = useNutrition();
  return (
    <button
      type="button"
      data-testid={`reset-${props.group}`}
      className="min-h-11 text-sm font-semibold text-text-purple"
      onClick={() => saveSettings(Settings_resetGroup(data.settings, props.group), "Reset this group of settings")}
    >
      Reset
    </button>
  );
}

function LoggingPreferences(): JSX.Element {
  const { data, saveSettings } = useNutrition();
  const { settings } = data;
  const [confirm, setConfirm] = useState(String(settings.confirmMs / 1000));
  const [duplicate, setDuplicate] = useState(String(settings.duplicateMs / 1000));
  const seconds = (text: string, min: number): number | undefined => {
    const value = Amount_parse(text);
    return value != null && value >= min && value <= 120 ? value * 1000 : undefined;
  };
  const commit = (event: FocusEvent<HTMLDivElement>): void => {
    if (event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    saveSettings({
      confirmMs: seconds(confirm, 1) ?? settings.confirmMs,
      duplicateMs: seconds(duplicate, 0) ?? settings.duplicateMs,
    });
  };
  return (
    <Stack>
      <div onBlur={commit}>
        <Row>
          <NumberField label="Show Logged for (seconds)" name="pref-confirm" value={confirm} onText={setConfirm} />
          <NumberField
            label="Ignore the same tap for (seconds)"
            name="pref-duplicate"
            value={duplicate}
            onText={setDuplicate}
          />
        </Row>
      </div>
      <Select
        label="After a tag or link logs a meal"
        name="pref-after"
        value={settings.afterQuickLog}
        options={[
          ["today", "Show Logged briefly, then Today"],
          ["minimal", "Stay on a plain Logged screen"],
        ]}
        onChange={(value) => saveSettings({ afterQuickLog: value as INutritionSettings["afterQuickLog"] })}
      />
      <Toggle
        name="pref-haptics"
        label="Vibrate when a meal is logged"
        checked={settings.haptics}
        onChange={(haptics) => saveSettings({ haptics })}
      />
      <Toggle
        name="pref-rice"
        label="Tell me when a meal already has rice"
        checked={settings.riceWarning}
        onChange={(riceWarning) => saveSettings({ riceWarning })}
      />
      <Toggle
        name="pref-dairy"
        label="Show dairy-free foods first"
        hint="Also adds a small note to foods with dairy"
        checked={settings.dairyFreeFirst}
        onChange={(dairyFreeFirst) => saveSettings({ dairyFreeFirst })}
      />
    </Stack>
  );
}

function CheckInPreferences(): JSX.Element {
  const { data, store, saveSettings } = useNutrition();
  const { checkIn } = data.settings;
  const change = (next: Partial<typeof checkIn>): void => {
    saveSettings({ checkIn: { ...(store.get()?.settings.checkIn ?? checkIn), ...next } });
  };
  return (
    <Stack>
      <Toggle
        name="checkin-enabled"
        label="Show a check-in button after I log food"
        hint="Opens another app's link. It never sends meal names or amounts."
        checked={checkIn.enabled}
        onChange={(enabled) => change({ enabled })}
      />
      {checkIn.enabled && (
        <>
          <SavedField
            label="Site address"
            name="checkin-url"
            type="url"
            placeholder="https://example.com"
            value={checkIn.baseUrl}
            onSave={(baseUrl) => change({ baseUrl })}
          />
          <Row>
            <Select
              label="Type"
              name="checkin-kind"
              value={checkIn.kind}
              options={[
                ["attribute", "Attribute"],
                ["task", "Task"],
              ]}
              onChange={(kind) => change({ kind: kind as "attribute" | "task" })}
            />
            <SavedField label="Id" name="checkin-value" value={checkIn.value} onSave={(value) => change({ value })} />
          </Row>
        </>
      )}
    </Stack>
  );
}
