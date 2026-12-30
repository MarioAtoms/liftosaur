import { JSX, useEffect, useState } from "react";
import { Nutrients_formatWithUnit } from "../nutrients";
import { IQuickResult, QuickLog_run, QuickLog_undo } from "../quickLog";
import { Session_quickContext, Session_store } from "../session";
import { ISuggestion, Suggestion_highProtein } from "../suggestions";
import { useStoreData } from "./context";

type ILogged = Extract<IQuickResult, { type: "logged" }>;

export default function WorkoutNudge(): JSX.Element | null {
  const store = Session_store();
  const data = useStoreData(store);
  const [logged, setLogged] = useState<ILogged>();
  const [error, setError] = useState(false);
  useEffect(() => {
    store.open().catch(() => undefined);
  }, [store]);
  if (data == null) {
    return null;
  }
  const log = async (row: ISuggestion): Promise<void> => {
    setError(false);
    try {
      const link = { type: "log" as const, kind: row.kind, id: row.id, portion: row.portion };
      const result = await QuickLog_run(link, Session_quickContext(), "tap");
      setLogged(result.type === "logged" ? result : undefined);
    } catch {
      setError(true);
    }
  };
  const undo = async (): Promise<void> => {
    await QuickLog_undo(logged!, store);
    setLogged(undefined);
  };
  return (
    <section
      data-testid="workout-nudge"
      className="mx-4 my-3 rounded-2xl bg-background-subtlecardpurple p-4 text-text-primary"
    >
      {logged != null ? (
        <div className="flex items-center gap-2">
          <p className="flex-1 text-sm" role="status">
            {logged.title}: {logged.detail}, {Nutrients_formatWithUnit(logged.total, "protein")} protein
          </p>
          <button type="button" className="min-h-12 px-3 font-semibold text-text-purple" onClick={undo}>
            Undo
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold">Log some protein</p>
          {error && <p className="text-sm text-text-error">Your phone didn&apos;t save that. Try again.</p>}
          {Suggestion_highProtein(data).map((row) => (
            <button
              key={`${row.kind}:${row.id}`}
              type="button"
              onClick={() => log(row)}
              className="flex min-h-12 w-full items-center justify-between gap-2 border-b border-border-neutral text-left text-sm"
            >
              <span className="min-w-0 truncate">{row.name}</span>
              <span className="shrink-0 font-semibold text-text-purple">
                {Nutrients_formatWithUnit(row.total, "protein")}
              </span>
            </button>
          ))}
        </>
      )}
    </section>
  );
}
