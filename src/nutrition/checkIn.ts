import { ICheckInSettings } from "./types";

export function CheckIn_url(settings: ICheckInSettings): string | undefined {
  const value = settings.value.trim();
  if (!settings.enabled || value === "") {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(settings.baseUrl.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:") {
    return undefined;
  }
  const params = new URLSearchParams({ [settings.kind === "task" ? "task" : "a"]: value });
  return `${url.origin}${url.pathname.replace(/\/$/, "")}/log?${params}`;
}
