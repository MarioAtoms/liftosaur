import { JSX, useRef, useState } from "react";
import { Link_tagBytes, NTAG213_CAPACITY_BYTES } from "../links";
import { Nfc_factory, Nfc_tagUrl, Nfc_writeAndVerify } from "../nfc";
import { Quick_run, Session_base } from "../session";
import { INfcTag } from "../types";
import { useNutrition } from "./context";
import { Share_text, Text_copy } from "./files";
import { TagActionFields } from "./tagActionFields";
import { Button, Field, Notice, Sheet, Stack, Toggle } from "./ui";

type IWriting = { state: "idle" | "waiting" } | { state: "done" | "failed"; text: string };

export function TagSheet(props: { tag: INfcTag; isNew: boolean; onClose: () => void }): JSX.Element {
  const { save, notify, store: nutrition } = useNutrition();
  const [tag, setTag] = useState(props.tag);
  const [saved, setSaved] = useState(!props.isNew);
  const [writing, setWriting] = useState<IWriting>({ state: "idle" });
  const stop = useRef<AbortController>(undefined);
  const url = Nfc_tagUrl(Session_base(), tag.id);
  const ready = tag.name.trim() !== "" && tag.action != null;
  const supported = Nfc_factory() != null;
  const store = async (value: INfcTag, text?: string): Promise<boolean> => {
    const next = { ...value, name: value.name.trim(), location: value.location.trim() };
    setTag(next);
    const done = await save([{ store: "tags", key: tag.id, value: next }], text);
    setSaved(saved || done);
    return done;
  };
  const write = async (): Promise<void> => {
    if (!(await store(tag))) {
      return;
    }
    stop.current = new AbortController();
    setWriting({ state: "waiting" });
    const result = await Nfc_writeAndVerify(Nfc_factory(), url, { signal: stop.current.signal });
    if (!result.success) {
      setWriting({ state: "failed", text: result.error.message });
      return;
    }
    const writtenAt = Date.now();
    const current = nutrition.get()?.tags[tag.id];
    if (current == null || current.deletedAt != null) {
      return;
    }
    await save([{ store: "tags", key: tag.id, value: { ...current, writtenAt } }]);
    setTag((shown) => ({ ...shown, writtenAt }));
    const text = result.data.verified
      ? "The tag is written, and it read back correctly."
      : "The tag is written. I couldn't read it back, so use Read a tag to check it.";
    setWriting({ state: "done", text });
  };
  const close = (): void => {
    stop.current?.abort();
    props.onClose();
  };
  const remove = async (): Promise<void> => {
    if (await store({ ...tag, deletedAt: Date.now() }, `Deleted ${tag.name}. A tap on this tag now logs nothing`)) {
      close();
    }
  };
  return (
    <Sheet title={props.isNew ? "New tag" : tag.name || "Tag"} name="tag-sheet" onClose={close}>
      <Stack>
        <Field
          label="Name"
          name="tag-name"
          placeholder="Morning smoothie"
          value={tag.name}
          onText={(name) => setTag({ ...tag, name })}
        />
        <Field
          label="Where it is (optional)"
          name="tag-location"
          placeholder="Shaker, rice cooker, fridge"
          value={tag.location}
          onText={(location) => setTag({ ...tag, location })}
        />
        <TagActionFields value={tag.action} onChange={(action) => setTag({ ...tag, action })} />
        <Toggle
          name="tag-enabled"
          label="Switched on"
          hint="When this is off, a tap logs nothing and says why"
          checked={tag.enabled}
          onChange={(enabled) => setTag({ ...tag, enabled })}
        />
        <Button
          name="tag-save"
          kind={supported ? "secondary" : "primary"}
          wide
          disabled={!ready}
          onClick={async () => {
            if (await store(tag, `Saved ${tag.name.trim()}`)) {
              close();
            }
          }}
        >
          Save
        </Button>
        {supported && (
          <Button name="tag-write" kind="primary" wide disabled={!ready || writing.state === "waiting"} onClick={write}>
            {tag.writtenAt != null ? "Save and write the tag again" : "Save and write the tag"}
          </Button>
        )}
        {writing.state === "waiting" && (
          <Notice name="tag-waiting">
            Hold the top of your phone against the tag, and keep it there until this message changes.
            <div className="mt-2">
              <Button name="tag-stop" small kind="quiet" onClick={() => stop.current?.abort()}>
                Stop
              </Button>
            </div>
          </Notice>
        )}
        {writing.state === "done" && <Notice name="tag-written">{writing.text}</Notice>}
        {writing.state === "failed" && (
          <Notice name="tag-failed" tone="error">
            {writing.text}
          </Notice>
        )}
        <div>
          <p className="text-xs text-text-secondary">Link on this tag</p>
          <p className="text-sm break-all" data-testid="tag-url">
            {url}
          </p>
          <p className="text-xs text-text-secondary">
            Uses {Link_tagBytes(url)} of the {NTAG213_CAPACITY_BYTES} bytes on a small NTAG213 tag. You can change what
            the tag logs later without writing it again. Tags are never locked.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button name="tag-copy" small onClick={() => Text_copy(url, notify, "Copied the tag link")}>
            Copy link
          </Button>
          <Button name="tag-share" small onClick={() => Share_text(tag.name, url, notify)}>
            Share link
          </Button>
          {saved && (
            <Button name="tag-test" small onClick={() => Quick_run({ type: "tag", id: tag.id }, "nfc", false)}>
              Test it now
            </Button>
          )}
          {saved && (
            <Button name="tag-delete" small kind="danger" onClick={remove}>
              Delete
            </Button>
          )}
        </div>
        {saved && (
          <p className="text-xs text-text-secondary">Test it now runs the saved action, so it logs the meal.</p>
        )}
      </Stack>
    </Sheet>
  );
}
