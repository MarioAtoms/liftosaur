import { INutritionLink, Link_build, Link_isSameApp, Link_parse, Link_tagBytes, NTAG213_CAPACITY_BYTES } from "./links";

export interface INdefRecord {
  recordType: string;
  data?: DataView | string;
}

export interface INdefReadingEvent {
  serialNumber?: string;
  message: { records: INdefRecord[] };
}

export interface INdefReader {
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write(message: { records: INdefRecord[] }, options?: { signal?: AbortSignal; overwrite?: boolean }): Promise<void>;
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener(type: string, listener: (event: unknown) => void): void;
}

export type INdefReaderFactory = () => INdefReader;

export interface INfcFailure {
  code:
    | "unsupported"
    | "permission"
    | "off"
    | "moved"
    | "read-only"
    | "too-long"
    | "timeout"
    | "cancelled"
    | "mismatch"
    | "unknown";
  message: string;
}

export type INfcResult<T> = { success: true; data: T } | { success: false; error: INfcFailure };

const MESSAGES: Record<INfcFailure["code"], string> = {
  unsupported: "This browser can't use NFC here. Open the app in Chrome on an Android phone, or copy the link instead.",
  permission: "NFC isn't allowed for this site. Allow NFC in Chrome's site settings, then try again.",
  off: "NFC looks switched off. Turn it on in Android settings, then try again.",
  moved: "The tag moved before it finished. Hold the phone still on the tag and try again.",
  "read-only": "This tag didn't accept the link. It may be locked or full. Try another tag, or copy the link.",
  "too-long": "This link is too long for a small NTAG213 tag. Use a bigger tag or a shorter link.",
  timeout: "No tag was found. Hold the top of the phone against the tag and try again.",
  cancelled: "Stopped.",
  mismatch: "The tag was written, but it read back a different link. Write it again.",
  unknown: "NFC didn't work this time. Try again, or copy the link instead.",
};

function failure(code: INfcFailure["code"]): { success: false; error: INfcFailure } {
  return { success: false, error: { code, message: MESSAGES[code] } };
}

export function Nfc_factory(): INdefReaderFactory | undefined {
  const host = globalThis as unknown as { NDEFReader?: new () => INdefReader; isSecureContext?: boolean };
  const Reader = host.NDEFReader;
  return Reader != null && host.isSecureContext !== false ? () => new Reader() : undefined;
}

export function Nfc_errorCode(error: unknown, during: "scan" | "write"): INfcFailure["code"] {
  const name = (error as { name?: string } | undefined)?.name;
  const message = String((error as { message?: string } | undefined)?.message ?? "");
  switch (name) {
    case "NotAllowedError":
      return during === "write" && /read.?only|overwrite|permission to write/i.test(message)
        ? "read-only"
        : "permission";
    case "NotSupportedError":
      return during === "write" && /tag|capacity|size|space/i.test(message) ? "read-only" : "off";
    case "NotReadableError":
      return "off";
    case "NetworkError":
      return during === "write" && /read.?only|not writable|size|capacity|i\/o|io error/i.test(message)
        ? "read-only"
        : "moved";
    case "AbortError":
      return "cancelled";
    default:
      return "unknown";
  }
}

export function Nfc_recordUrl(event: INdefReadingEvent): string | undefined {
  for (const record of event.message.records) {
    if ((record.recordType !== "url" && record.recordType !== "absolute-url") || record.data == null) {
      continue;
    }
    return typeof record.data === "string" ? record.data : new TextDecoder().decode(record.data);
  }
  return undefined;
}

export function Nfc_parse(
  event: INdefReadingEvent,
  base: string,
  assetBase: string
): { type: "link"; link: INutritionLink; url: string } | { type: "foreign"; url: string } | { type: "empty" } {
  const url = Nfc_recordUrl(event);
  if (url == null) {
    return { type: "empty" };
  }
  const link = Link_isSameApp(url, base) ? Link_parse(url, assetBase) : undefined;
  return link != null ? { type: "link", link, url } : { type: "foreign", url };
}

export interface INfcWait {
  signal?: AbortSignal;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 20000;

function withTimeout(wait: INfcWait): { controller: AbortController; timedOut: () => boolean; done: () => void } {
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, wait.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const onAbort = (): void => controller.abort();
  wait.signal?.addEventListener("abort", onAbort);
  return {
    controller,
    timedOut: () => expired,
    done: () => {
      clearTimeout(timer);
      wait.signal?.removeEventListener("abort", onAbort);
    },
  };
}

export async function Nfc_write(
  factory: INdefReaderFactory | undefined,
  url: string,
  wait: INfcWait = {}
): Promise<INfcResult<string>> {
  if (factory == null) {
    return failure("unsupported");
  }
  const timer = withTimeout(wait);
  try {
    await factory().write(
      { records: [{ recordType: "url", data: url }] },
      { signal: timer.controller.signal, overwrite: true }
    );
    return { success: true, data: url };
  } catch (error) {
    if (timer.timedOut()) {
      return failure("timeout");
    }
    const code = Nfc_errorCode(error, "write");
    return failure(code === "read-only" && Link_tagBytes(url) > NTAG213_CAPACITY_BYTES ? "too-long" : code);
  } finally {
    timer.done();
  }
}

export async function Nfc_readOnce(
  factory: INdefReaderFactory | undefined,
  wait: INfcWait = {}
): Promise<INfcResult<INdefReadingEvent>> {
  if (factory == null) {
    return failure("unsupported");
  }
  const timer = withTimeout(wait);
  const reader = factory();
  try {
    return await new Promise<INfcResult<INdefReadingEvent>>((resolve) => {
      timer.controller.signal.addEventListener("abort", () =>
        resolve(failure(timer.timedOut() ? "timeout" : "cancelled"))
      );
      reader.addEventListener("reading", (event) => resolve({ success: true, data: event as INdefReadingEvent }));
      reader.addEventListener("readingerror", () => resolve(failure("moved")));
      reader.scan({ signal: timer.controller.signal }).catch((error) => resolve(failure(Nfc_errorCode(error, "scan"))));
    });
  } finally {
    timer.done();
    timer.controller.abort();
  }
}

export async function Nfc_writeAndVerify(
  factory: INdefReaderFactory | undefined,
  url: string,
  wait: INfcWait = {}
): Promise<INfcResult<{ verified: boolean }>> {
  const written = await Nfc_write(factory, url, wait);
  if (!written.success) {
    return written;
  }
  const read = await Nfc_readOnce(factory, {
    ...wait,
    timeoutMs: Math.min(wait.timeoutMs ?? DEFAULT_TIMEOUT_MS, 8000),
  });
  if (!read.success) {
    return { success: true, data: { verified: false } };
  }
  return Nfc_recordUrl(read.data) === url ? { success: true, data: { verified: true } } : failure("mismatch");
}

export async function Nfc_listen(
  factory: INdefReaderFactory | undefined,
  onRead: (event: INdefReadingEvent) => void,
  onError: (error: INfcFailure) => void
): Promise<INfcResult<() => void>> {
  if (factory == null) {
    return failure("unsupported");
  }
  const controller = new AbortController();
  const reader = factory();
  const reading = (event: unknown): void => onRead(event as INdefReadingEvent);
  const failed = (): void => onError({ code: "moved", message: MESSAGES.moved });
  reader.addEventListener("reading", reading);
  reader.addEventListener("readingerror", failed);
  try {
    await reader.scan({ signal: controller.signal });
  } catch (error) {
    return failure(Nfc_errorCode(error, "scan"));
  }
  return {
    success: true,
    data: () => {
      reader.removeEventListener("reading", reading);
      reader.removeEventListener("readingerror", failed);
      controller.abort();
    },
  };
}

export function Nfc_tagUrl(base: string, tagId: string): string {
  return Link_build(base, { type: "tag", id: tagId });
}
