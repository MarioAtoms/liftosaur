import { JSX, useRef, useState } from "react";
import { Diary_bySection, Diary_copy, Diary_day, Diary_sum, Diary_yesterday } from "../diary";
import { LocalDay_add, LocalDay_label } from "../localDay";
import { DAY_TYPE_LABELS, Target_dayType, Target_forType } from "../targets";
import { IDayTypeId, ILogEntry, INutrientKey, INutritionTotal, ITargets } from "../types";
import { SEED_DISCLAIMER } from "../seed";
import { useNutrition } from "./context";
import { CheckInButton } from "./checkInButton";
import { CopyMealSheet } from "./copyMealSheet";
import { DaySheet } from "./daySheet";
import { EntrySheet } from "./entrySheet";
import { IconDumbbell, IconLeft, IconPlus, IconRight } from "./icons";
import { MacroBar, MacroLine, ProteinRing } from "./macros";
import { BackupReminder, PlannedMeals, Suggestions, Usuals } from "./todayExtras";
import { Button, Card, Heading, IconButton } from "./ui";
import { SaveMealSheet } from "./saveMealSheet";
import { Portion_label } from "../amounts";
import { useOneAtATime } from "./useOneAtATime";
import { useToday } from "./useToday";

export function TodayScreen(props: { date?: string }): JSX.Element {
  const { data, host, go, replace, save, notify, newId } = useNutrition();
  const today = useToday();
  const { once } = useOneAtATime();
  const date = props.date ?? today;
  const [entry, setEntry] = useState<ILogEntry>();
  const [showDay, setShowDay] = useState(false);
  const [saveEntries, setSaveEntries] = useState<{ name: string; entries: ILogEntry[] }>();
  const swipe = useRef<{ x: number; y: number } | undefined>(undefined);
  const entries = Diary_day(data.logs, date);
  const total = Diary_sum(entries);
  const dayType = Target_dayType(data, date, host.workoutDays);
  const targets = Target_forType(data.settings, dayType);
  const setDate = (next: string): void => replace({ name: "today", date: next === today ? undefined : next });

  const [copyEntries, setCopyEntries] = useState<{ name: string; entries: ILogEntry[] }>();

  const copy = async (from: ILogEntry[], label: string): Promise<void> => {
    if (from.length === 0) {
      notify(`${label} has no meals to copy.`);
      return;
    }
    const copies = Diary_copy(from, date, newId, Date.now());
    await save(
      copies.map((row) => ({ store: "logs", key: row.id, value: row })),
      `Copied ${copies.length} ${copies.length === 1 ? "entry" : "entries"} from ${label.toLowerCase()}`
    );
  };

  return (
    <div
      className="pb-8"
      onTouchStart={(event) => {
        swipe.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      }}
      onTouchEnd={(event) => {
        const direction = swipeDirection(swipe.current, event);
        if (direction !== 0) {
          setDate(LocalDay_add(date, direction));
        }
      }}
    >
      <DayBar date={date} today={today} onDate={setDate} onOpen={() => setShowDay(true)} />
      {date === today && <BackupReminder />}
      <Summary total={total} targets={targets} dayType={dayType} worked={host.workoutDays.has(date)} />
      {data.settings.showUsuals && <Usuals date={date} />}
      <PlannedMeals date={date} />
      {Diary_bySection(data.settings.sections, entries).map((row) => (
        <section key={row.section.id} data-testid={`section-${row.section.id}`}>
          <Heading
            right={
              <IconButton
                name={`add-${row.section.id}`}
                label={`Add to ${row.section.name}`}
                onClick={() => go({ name: "add", date, sectionId: row.section.id })}
                className="text-text-purple"
              >
                <IconPlus />
              </IconButton>
            }
          >
            {row.section.name}
          </Heading>
          {row.entries.length > 0 ? (
            <SectionEntries
              entries={row.entries}
              total={row.total}
              onEntry={setEntry}
              onSave={() => setSaveEntries({ name: row.section.name, entries: row.entries })}
              onCopy={() => setCopyEntries({ name: row.section.name, entries: row.entries })}
            />
          ) : (
            <p className="border-b border-border-neutral pb-3 text-sm text-text-secondary">Nothing logged</p>
          )}
        </section>
      ))}
      {date === today && entries.length > 0 && (
        <div className="mt-4">
          <CheckInButton />
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        <Button
          name="copy-yesterday"
          small
          onClick={() => once(() => copy(Diary_yesterday(data, date), "The day before"))}
        >
          Copy the day before
        </Button>
        {entries.length > 0 && (
          <Button name="save-day" small onClick={() => setSaveEntries({ name: "Full day", entries })}>
            Save day as a meal
          </Button>
        )}
      </div>
      {data.settings.showSuggestions && date === today && <Suggestions total={total} targets={targets} date={date} />}
      <p className="mt-8 text-xs text-text-secondary">{SEED_DISCLAIMER}</p>
      {entry != null && <EntrySheet entry={entry} onClose={() => setEntry(undefined)} />}
      {showDay && (
        <DaySheet
          date={date}
          onDate={setDate}
          onCopy={(from) => copy(Diary_day(data.logs, from), LocalDay_label(from, today))}
          onClose={() => setShowDay(false)}
        />
      )}
      {saveEntries != null && <SaveMealSheet {...saveEntries} onClose={() => setSaveEntries(undefined)} />}
      {copyEntries != null && <CopyMealSheet {...copyEntries} onClose={() => setCopyEntries(undefined)} />}
    </div>
  );
}

function swipeDirection(start: { x: number; y: number } | undefined, event: React.TouchEvent): -1 | 0 | 1 {
  const end = event.changedTouches[0];
  const inScroller = (event.target as Element).closest?.(".overflow-x-auto, [role=dialog]") != null;
  if (start == null || inScroller) {
    return 0;
  }
  const dx = end.clientX - start.x;
  if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(end.clientY - start.y)) {
    return 0;
  }
  return dx < 0 ? 1 : -1;
}

function DayBar(props: {
  date: string;
  today: string;
  onDate: (date: string) => void;
  onOpen: () => void;
}): JSX.Element {
  const { date, today, onDate, onOpen } = props;
  return (
    <div className="flex items-center justify-between">
      <IconButton name="day-previous" label="Previous day" onClick={() => onDate(LocalDay_add(date, -1))}>
        <IconLeft />
      </IconButton>
      <button
        type="button"
        data-testid="day-open"
        aria-label={`${LocalDay_label(date, today)}, open calendar and day options`}
        onClick={onOpen}
        className="min-h-12 px-4 text-base font-bold underline decoration-dotted underline-offset-4"
      >
        {LocalDay_label(date, today)}
      </button>
      <IconButton name="day-next" label="Next day" onClick={() => onDate(LocalDay_add(date, 1))}>
        <IconRight />
      </IconButton>
    </div>
  );
}

function Summary(props: {
  total: INutritionTotal;
  targets: ITargets;
  dayType: IDayTypeId;
  worked: boolean;
}): JSX.Element {
  const { data, go } = useNutrition();
  const { total, targets, dayType, worked } = props;
  const others = data.settings.visibleNutrients.filter((key) => key !== "protein");
  const [first, second] = [others.slice(0, 3), others.slice(3)];
  const bars = (keys: INutrientKey[]): JSX.Element[] =>
    keys.map((key) => <MacroBar key={key} nutrient={key} total={total} targets={targets} />);
  const hasTargets = Object.keys(targets).length > 0;
  return (
    <Card name="today-summary">
      <div className="flex items-center gap-4">
        <ProteinRing total={total} targets={targets} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">{bars(first)}</div>
      </div>
      {second.length > 0 && <div className="mt-3 grid grid-cols-2 gap-4">{bars(second)}</div>}
      {total.unknown.length > 0 && (
        <p className="mt-3 text-xs text-text-secondary">A plus sign means an item has no value for that nutrient.</p>
      )}
      <div className="mt-2 flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-1 text-text-secondary">
          {worked && <IconDumbbell size={18} className="text-text-purple" />}
          {worked ? "Workout logged" : dayType === "default" ? "" : DAY_TYPE_LABELS[dayType]}
        </span>
        <button
          type="button"
          data-testid="edit-targets"
          className="min-h-11 font-semibold text-text-purple"
          onClick={() => go({ name: "targets" })}
        >
          {hasTargets ? "Edit targets" : "Set targets"}
        </button>
      </div>
    </Card>
  );
}

function SectionEntries(props: {
  entries: ILogEntry[];
  total: INutritionTotal;
  onEntry: (entry: ILogEntry) => void;
  onSave: () => void;
  onCopy: () => void;
}): JSX.Element {
  return (
    <>
      <ul>
        {props.entries.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              data-testid="log-entry"
              onClick={() => props.onEntry(entry)}
              className="flex min-h-14 w-full items-center gap-3 border-b border-border-neutral py-2 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base">{entry.name}</span>
                <MacroLine total={entry} estimated={entry.estimated} />
              </span>
              <span className="shrink-0 text-xs text-text-secondary">
                {entry.kind === "quick" ? "" : Portion_label(entry.portion)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between pt-1">
        <MacroLine total={props.total} />
        <span className="flex shrink-0 gap-4">
          <button
            type="button"
            data-testid="copy-section"
            className="min-h-11 text-sm font-semibold text-text-purple"
            onClick={props.onCopy}
          >
            Copy
          </button>
          <button
            type="button"
            data-testid="save-section"
            className="min-h-11 text-sm font-semibold text-text-purple"
            onClick={props.onSave}
          >
            Save as a meal
          </button>
        </span>
      </div>
    </>
  );
}
