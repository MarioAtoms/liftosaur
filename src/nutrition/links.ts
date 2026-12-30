import { ILinkScreen, IPortion, ITargetKind } from "./types";

export type INutritionLink =
  | { type: "open"; screen: ILinkScreen; id?: string }
  | { type: "log"; kind?: ITargetKind; id: string; portion?: IPortion; sectionId?: string }
  | { type: "tag"; id: string }
  | { type: "repeat-last" }
  | { type: "copy-yesterday" }
  | { type: "invalid"; reason: string };

const SCREENS: ILinkScreen[] = ["today", "recipes", "favorites", "grocery", "nfc", "reports", "plan", "usuals"];
const ID_PATTERN = /^[a-z0-9][a-z0-9_ -]{0,79}$/i;
const MAX_SERVINGS = 50;
const MAX_GRAMS = 10000;

export const NTAG213_CAPACITY_BYTES = 137;
const NDEF_OVERHEAD_BYTES = 7;

export function Link_base(origin: string, assetBase: string): string {
  return `${origin}${assetBase}/app/`;
}

function validId(id: string | null): id is string {
  return id != null && ID_PATTERN.test(id);
}

function readNumber(params: URLSearchParams, name: string, max: number): number | undefined | "invalid" {
  const raw = params.get(name);
  if (raw == null || raw === "") {
    return undefined;
  }
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    return "invalid";
  }
  const value = Number(raw);
  return value > 0 && value <= max ? value : "invalid";
}

function parseLog(params: URLSearchParams): INutritionLink {
  const kinds: ITargetKind[] = ["recipe", "food", "meal"];
  const kind = kinds.find((candidate) => params.has(candidate));
  const id = kind != null ? params.get(kind) : null;
  if (!validId(id)) {
    return { type: "invalid", reason: "This link doesn't name a meal, so nothing was logged." };
  }
  const servings = readNumber(params, "servings", MAX_SERVINGS);
  const grams = readNumber(params, "grams", MAX_GRAMS);
  if (servings === "invalid" || grams === "invalid") {
    return { type: "invalid", reason: "The amount in this link isn't a number I can use, so nothing was logged." };
  }
  const section = params.get("section");
  const link: INutritionLink = { type: "log", id };
  if (kind !== "meal") {
    link.kind = kind;
  }
  if (grams != null) {
    link.portion = params.get("cooked") === "1" ? { grams, cooked: true } : { grams };
  } else if (servings != null) {
    link.portion = { servings };
  }
  if (validId(section)) {
    link.sectionId = section;
  }
  return link;
}

function fromRoute(route: string, params: URLSearchParams): INutritionLink {
  const parts = route.split("/").filter((part) => part !== "");
  const [head, id] = parts;
  if (head == null || head === "today") {
    return { type: "open", screen: "today" };
  }
  if (head === "log") {
    return parseLog(params);
  }
  if (head === "tag") {
    const tagId = id ?? params.get("id");
    return validId(tagId) ? { type: "tag", id: tagId } : { type: "invalid", reason: "This tag link is incomplete." };
  }
  if (head === "repeat-last" || head === "copy-yesterday") {
    return { type: head };
  }
  if (head === "recipes" || head === "recipe") {
    const recipeId = id ?? params.get("id");
    return validId(recipeId) ? { type: "open", screen: "recipe", id: recipeId } : { type: "open", screen: "recipes" };
  }
  const screen = SCREENS.find((candidate) => candidate === head);
  return screen != null
    ? { type: "open", screen }
    : { type: "invalid", reason: "This nutrition link isn't one the app knows." };
}

export function Link_parse(href: string, assetBase: string): INutritionLink | undefined {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return undefined;
  }
  const prefix = `${assetBase}/app`;
  if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) {
    return undefined;
  }
  const route = url.searchParams.get("nutrition");
  if (route != null) {
    return fromRoute(route, url.searchParams);
  }
  const hash = url.hash.replace(/^#/, "");
  if (hash === "/nutrition" || hash.startsWith("/nutrition/") || hash.startsWith("/nutrition?")) {
    const [path, query] = hash.split("?");
    return fromRoute(path.slice("/nutrition".length), new URLSearchParams(query ?? ""));
  }
  const path = url.pathname.slice(prefix.length);
  if (path === "/nutrition" || path.startsWith("/nutrition/")) {
    return fromRoute(path.slice("/nutrition".length).replace(/\/index\.html$/, ""), url.searchParams);
  }
  return undefined;
}

export function Link_build(base: string, link: Exclude<INutritionLink, { type: "invalid" }>): string {
  const params = new URLSearchParams();
  if (link.type === "open") {
    params.set("nutrition", link.screen === "recipe" ? "recipe" : link.screen);
    if (link.id != null) {
      params.set("id", link.id);
    }
  } else if (link.type === "log") {
    params.set("nutrition", "log");
    params.set(link.kind ?? "meal", link.id);
    if (link.portion?.grams != null) {
      params.set("grams", String(link.portion.grams));
      if (link.portion.cooked) {
        params.set("cooked", "1");
      }
    } else if (link.portion?.servings != null && link.portion.servings !== 1) {
      params.set("servings", String(link.portion.servings));
    }
    if (link.sectionId != null) {
      params.set("section", link.sectionId);
    }
  } else if (link.type === "tag") {
    params.set("nutrition", "tag");
    params.set("id", link.id);
  } else {
    params.set("nutrition", link.type);
  }
  return `${base}?${params.toString()}`;
}

export function Link_isSameApp(href: string, base: string): boolean {
  try {
    const url = new URL(href);
    const own = new URL(base);
    return url.origin === own.origin && url.pathname.startsWith(own.pathname.replace(/\/$/, ""));
  } catch {
    return false;
  }
}

export function Link_tagBytes(href: string): number {
  const withoutPrefix = href.replace(/^https:\/\/(www\.)?/, "").replace(/^http:\/\/(www\.)?/, "");
  return new TextEncoder().encode(withoutPrefix).length + NDEF_OVERHEAD_BYTES;
}
