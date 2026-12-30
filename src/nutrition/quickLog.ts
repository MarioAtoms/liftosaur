import {
  Diary_build,
  Diary_copy,
  Diary_latest,
  Diary_resolveSection,
  Diary_riceWarning,
  Diary_sum,
  Diary_yesterday,
  ILogRequest,
} from "./diary";
import { Log_plan } from "./logging";
import { LocalDay_of } from "./localDay";
import { INutritionLink } from "./links";
import { INutritionStore } from "./store";
import {
  ILinkScreen,
  ILogEntry,
  INfcTag,
  INutritionData,
  INutritionTotal,
  INutritionWrite,
  IPortion,
  ITargetKind,
} from "./types";

export type IQuickResult =
  | {
      type: "logged";
      title: string;
      detail: string;
      total: INutritionTotal;
      entryIds: string[];
      duplicate: boolean;
      actionKey: string;
      note?: string;
      alsoUndo?: INutritionWrite[];
    }
  | {
      type: "needs-portion";
      kind: ITargetKind;
      id: string;
      sectionId?: string;
      via: ILogEntry["via"];
      actionKey: string;
    }
  | { type: "open"; screen: ILinkScreen; id?: string }
  | { type: "message"; title: string; detail: string; tagId?: string };

export interface IQuickContext {
  store: INutritionStore;
  now: () => number;
  newId: () => string;
}

export function QuickLog_resolveKind(data: INutritionData, id: string): ITargetKind | undefined {
  if (data.meals[id] != null && data.meals[id].deletedAt == null) {
    return "meal";
  }
  if (data.recipes[id] != null && data.recipes[id].deletedAt == null) {
    return "recipe";
  }
  return data.foods[id] != null && data.foods[id].deletedAt == null ? "food" : undefined;
}

const NOT_FOUND =
  "Nothing was logged. The meal in this link isn't on this device. Import your backup or pick another meal.";

export async function QuickLog_run(
  link: INutritionLink,
  context: IQuickContext,
  via: ILogEntry["via"] = "link"
): Promise<IQuickResult> {
  const data = await context.store.open();
  switch (link.type) {
    case "invalid":
      return { type: "message", title: "Nothing logged", detail: link.reason };
    case "open":
      return { type: "open", screen: link.screen, id: link.id };
    case "tag":
      return runTag(data, link.id, context);
    case "repeat-last":
      return repeatLast(data, context, via);
    case "copy-yesterday":
      return copyYesterday(data, context);
    case "log": {
      const kind = link.kind ?? QuickLog_resolveKind(data, link.id);
      if (kind == null) {
        return { type: "message", title: "Nothing logged", detail: NOT_FOUND };
      }
      const { grams, cooked } = link.portion ?? {};
      const portion = cooked && kind !== "recipe" ? { grams } : link.portion;
      const request: ILogRequest = { kind, id: link.id, portion, sectionId: link.sectionId, via };
      return logTarget(data, request, context, `log:${kind}:${link.id}:${portionKey(link.portion)}`);
    }
  }
}

function portionKey(portion: IPortion | undefined): string {
  return portion?.grams != null
    ? `${portion.grams}g${portion.cooked ? " cooked" : ""}`
    : portion?.servings != null
      ? `${portion.servings}x`
      : "";
}

async function runTag(data: INutritionData, id: string, context: IQuickContext): Promise<IQuickResult> {
  const tag = data.tags[id];
  const problem = tagProblem(tag);
  if (problem != null) {
    return { type: "message", title: "Nothing logged", detail: problem, tagId: id };
  }
  const action = tag.action!;
  const used = { ...tag, lastUsedAt: context.now() };
  await context.store.commit([{ store: "tags", key: id, value: used, keepStamp: true }]);
  if (action.type === "open") {
    return { type: "open", screen: action.screen };
  }
  if (action.type === "log") {
    const request: ILogRequest = {
      kind: action.kind,
      id: action.id,
      portion: action.portion,
      sectionId: action.sectionId,
      via: "nfc",
    };
    return logTarget(data, request, context, `log:${action.kind}:${action.id}:${portionKey(action.portion)}`);
  }
  return action.type === "repeat-last" ? repeatLast(data, context, "nfc") : copyYesterday(data, context);
}

function tagProblem(tag: INfcTag | undefined): string | undefined {
  if (tag == null) {
    return "This tag isn't set up on this device. Import your backup, or set the tag up in NFC tags.";
  }
  if (tag.deletedAt != null) {
    return `"${tag.name}" was deleted in NFC tags. Write the tag again to use it.`;
  }
  if (!tag.enabled) {
    return `"${tag.name}" is switched off in NFC tags.`;
  }
  return tag.action == null ? `"${tag.name}" has no meal assigned yet.` : undefined;
}

async function logTarget(
  data: INutritionData,
  request: ILogRequest,
  context: IQuickContext,
  actionKey: string
): Promise<IQuickResult> {
  const now = context.now();
  const built = Diary_build(data, request, context.newId(), now);
  if (built.type === "not-found") {
    return { type: "message", title: "Nothing logged", detail: NOT_FOUND };
  }
  if (built.type === "needs-portion") {
    return {
      type: "needs-portion",
      kind: request.kind,
      id: request.id,
      sectionId: request.sectionId,
      via: request.via,
      actionKey,
    };
  }
  const { date, sectionId } = built.entry;
  const rice = Diary_riceWarning(data, { kind: request.kind, id: request.id, date, sectionId });
  const result = await saveOnce([built.entry], built.entry.name, context, actionKey, now);
  return rice != null && result.type === "logged" && !result.duplicate
    ? { ...result, note: `${rice.name} already includes rice in this meal.` }
    : result;
}

export async function QuickLog_withPortion(
  request: Extract<IQuickResult, { type: "needs-portion" }>,
  choice: { portion: IPortion; sectionId: string; saveAs?: string; makeUsual?: boolean },
  context: IQuickContext
): Promise<IQuickResult> {
  const now = context.now();
  const { kind, id, via } = request;
  const plan = Log_plan(
    await context.store.open(),
    { kind, id, portion: choice.portion, sectionId: choice.sectionId, via },
    { id: context.newId(), now, riceOk: true, savePortionAs: choice.saveAs, makeUsual: choice.makeUsual }
  );
  if (plan.type !== "write") {
    return { type: "message", title: "Nothing logged", detail: NOT_FOUND };
  }
  const remembered = plan.writes.filter((write) => write.store !== "logs");
  const result = await saveOnce([plan.entry], plan.entry.name, context, request.actionKey, now);
  if (result.type !== "logged" || result.duplicate) {
    return result;
  }
  return { ...result, alsoUndo: await context.store.commit(remembered).catch(() => []) };
}

async function saveOnce(
  entries: ILogEntry[],
  name: string,
  context: IQuickContext,
  actionKey: string,
  now: number
): Promise<IQuickResult> {
  const result = await context.store.logOnce(actionKey, entries, now);
  const duplicate = result.status === "duplicate";
  const logs = context.store.get()?.logs ?? {};
  const saved = duplicate ? result.entryIds.map((id) => logs[id]).filter((entry) => entry != null) : entries;
  return {
    type: "logged",
    title: duplicate ? "Already logged just now" : "Logged",
    detail: name,
    total: Diary_sum(saved),
    entryIds: saved.map((entry) => entry.id),
    duplicate,
    actionKey,
  };
}

function repeatLast(data: INutritionData, context: IQuickContext, via: ILogEntry["via"]): Promise<IQuickResult> {
  const now = context.now();
  const last = Diary_latest(data, LocalDay_of(now));
  if (last == null) {
    return Promise.resolve({ type: "message", title: "Nothing logged", detail: "There is no earlier meal to repeat." });
  }
  const [entry] = Diary_copy([last], LocalDay_of(now), context.newId, now);
  const sectionId = Diary_resolveSection(data.settings.sections, undefined, now);
  return saveOnce([{ ...entry, sectionId, via }], last.name, context, "repeat-last", now);
}

function copyYesterday(data: INutritionData, context: IQuickContext): Promise<IQuickResult> {
  const now = context.now();
  const today = LocalDay_of(now);
  const entries = Diary_copy(Diary_yesterday(data, today), today, context.newId, now);
  if (entries.length === 0) {
    return Promise.resolve({ type: "message", title: "Nothing logged", detail: "Yesterday has no meals to copy." });
  }
  const name = `${entries.length} ${entries.length === 1 ? "entry" : "entries"} from yesterday`;
  return saveOnce(entries, name, context, `copy-yesterday:${today}`, now);
}

export async function QuickLog_undo(
  result: { entryIds: string[]; actionKey: string; alsoUndo?: INutritionWrite[] },
  store: INutritionStore
): Promise<void> {
  const removed = result.entryIds.map((id): INutritionWrite => ({ store: "logs", key: id, value: undefined }));
  await store.commit([...removed, ...(result.alsoUndo ?? [])]);
  await store.forgetAction(result.actionKey);
}
