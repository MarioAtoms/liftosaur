import { JSX, useEffect, useSyncExternalStore } from "react";
import { Diary_lastPortion, Diary_resolveSection, ILogRequest } from "../diary";
import { Log_plan } from "../logging";
import { Nutrients_formatWithUnit } from "../nutrients";
import { IQuickResult, QuickLog_undo } from "../quickLog";
import { Quick_dismiss, Quick_get, Quick_subscribe } from "../session";
import { CheckInButton } from "./checkInButton";
import { useNutrition } from "./context";
import { IconCheck } from "./icons";
import { IPortionChoice, PortionSheet } from "./portionSheet";
import { Button, Sheet, Stack } from "./ui";
import { Target_name } from "./useLogFlow";

type ILogged = Extract<IQuickResult, { type: "logged" }>;

export function QuickOverlay(): JSX.Element | null {
  const { data } = useNutrition();
  const quick = useSyncExternalStore(Quick_subscribe, Quick_get);
  const { result, error, running, fromLink, serial } = quick;
  const minimal = fromLink && data.settings.afterQuickLog === "minimal";
  const isLogged = result?.type === "logged";
  useEffect(() => {
    if (!isLogged || minimal) {
      return undefined;
    }
    const timer = setTimeout(Quick_dismiss, data.settings.confirmMs);
    return () => clearTimeout(timer);
  }, [serial]);

  if (running) {
    return (
      <Shell minimal={minimal}>
        <p className="text-lg font-semibold">Logging</p>
      </Shell>
    );
  }
  if (error != null) {
    return (
      <Shell minimal={false} alert>
        <p className="text-lg font-bold">Not logged</p>
        <p className="mt-1 text-sm">{error}</p>
        <div className="mt-3">
          <Button name="quick-close" wide onClick={Quick_dismiss}>
            Close
          </Button>
        </div>
      </Shell>
    );
  }
  if (result == null || result.type === "open") {
    return null;
  }
  if (result.type === "needs-portion") {
    return <FirstWeight request={result} />;
  }
  if (result.type === "message") {
    return <Explanation title={result.title} detail={result.detail} />;
  }
  return <Logged result={result} minimal={minimal} />;
}

function Shell(props: { minimal: boolean; alert?: boolean; children: React.ReactNode }): JSX.Element {
  if (props.minimal) {
    return (
      <div
        data-testid="quick-minimal"
        role="status"
        className="absolute inset-0 z-[70] flex flex-col justify-center bg-background-default px-6"
      >
        {props.children}
      </div>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-20 z-[70] px-3">
      <div
        data-testid="quick-confirmation"
        role={props.alert ? "alert" : "status"}
        className="pointer-events-auto rounded-2xl border border-border-purple bg-background-default p-4 shadow-2xl"
      >
        {props.children}
      </div>
    </div>
  );
}

function Logged(props: { result: ILogged; minimal: boolean }): JSX.Element {
  const { store, notify } = useNutrition();
  const { result, minimal } = props;
  const undo = async (): Promise<void> => {
    await QuickLog_undo(result, store);
    Quick_dismiss();
    notify(`Took ${result.detail} back out`);
  };
  return (
    <Shell minimal={minimal}>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-button-primarybackground text-button-primarylabel">
          <IconCheck />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold" data-testid="quick-title">
            {result.title}
          </p>
          <p className="truncate text-sm">{result.detail}</p>
          <p className="text-sm font-semibold text-text-purple" data-testid="quick-protein">
            {result.duplicate ? "" : "+"}
            {Nutrients_formatWithUnit(result.total, "protein")} protein ·{" "}
            {Nutrients_formatWithUnit(result.total, "calories")}
          </p>
        </div>
        <Button name="quick-undo" onClick={undo}>
          Undo
        </Button>
      </div>
      {minimal && (
        <div className="mt-8">
          <Stack>
            <Button name="quick-today" kind="primary" wide onClick={Quick_dismiss}>
              Open Today
            </Button>
            <CheckInButton />
          </Stack>
        </div>
      )}
    </Shell>
  );
}

function Explanation(props: { title: string; detail: string }): JSX.Element {
  const { go } = useNutrition();
  return (
    <Sheet title={props.title} name="quick-message" onClose={Quick_dismiss}>
      <Stack>
        <p>{props.detail}</p>
        <Button
          name="quick-message-tags"
          wide
          onClick={() => {
            Quick_dismiss();
            go({ name: "nfc" });
          }}
        >
          Open NFC tags
        </Button>
        <Button name="quick-message-close" kind="primary" wide onClick={Quick_dismiss}>
          OK
        </Button>
      </Stack>
    </Sheet>
  );
}

function FirstWeight(props: { request: Extract<IQuickResult, { type: "needs-portion" }> }): JSX.Element {
  const context = useNutrition();
  const { data, save, newId } = context;
  const { request } = props;
  const now = Date.now();
  const submit = async (choice: IPortionChoice): Promise<void> => {
    const { portion, sectionId } = choice;
    const log: ILogRequest = { kind: request.kind, id: request.id, portion, sectionId, via: request.via };
    const plan = Log_plan(data, log, { id: newId(), now: Date.now(), riceOk: true, savePortionAs: choice.saveAs });
    if (plan.type === "write" && (await save(plan.writes, `Logged ${plan.entry.name}`))) {
      Quick_dismiss();
    }
  };
  return (
    <PortionSheet
      kind={request.kind}
      id={request.id}
      title={Target_name(context, request)}
      start={Diary_lastPortion(data, request.kind, request.id)}
      sectionId={Diary_resolveSection(data.settings.sections, request.sectionId, now)}
      action="Log it and remember"
      onSubmit={submit}
      onClose={Quick_dismiss}
    />
  );
}
