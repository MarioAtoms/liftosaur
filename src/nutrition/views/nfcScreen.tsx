import { JSX, useState } from "react";
import { Nfc_factory } from "../nfc";
import { Session_base } from "../session";
import { TagText_target } from "../tagText";
import { INfcTag } from "../types";
import { useNutrition } from "./context";
import { IconTag } from "./icons";
import { NfcReader } from "./nfcReader";
import { TagSheet } from "./tagSheet";
import { Button, Empty, Notice } from "./ui";

export function NfcScreen(): JSX.Element {
  const { data, newId } = useNutrition();
  const [editing, setEditing] = useState<{ tag: INfcTag; isNew: boolean }>();
  const supported = Nfc_factory() != null;
  const tags = Object.values(data.tags)
    .filter((tag) => tag.deletedAt == null)
    .sort((a, b) => a.createdAt - b.createdAt);
  const create = (): void => {
    const id = newId();
    setEditing({ tag: { id, name: "", location: "", enabled: true, createdAt: Date.now() }, isNew: true });
  };
  return (
    <div className="pb-8" data-testid="nfc-screen">
      {!supported && (
        <Notice name="nfc-unsupported" tone="warning">
          This browser can&apos;t write NFC tags. Open the app in Chrome on an Android phone. You can still set tags up
          here and copy their links into an NFC app.
        </Notice>
      )}
      <p className="my-3 text-sm">
        Stick a tag on the rice cooker or shaker. Tap your phone on it, and the meal is logged.
      </p>
      <Button name="tag-new" kind="primary" wide onClick={create}>
        New tag
      </Button>
      <ul className="mt-4">
        {tags.map((tag) => (
          <li key={tag.id}>
            <button
              type="button"
              data-testid={`tag-${tag.id}`}
              onClick={() => setEditing({ tag, isNew: false })}
              className="flex min-h-16 w-full items-center gap-3 border-b border-border-neutral py-2 text-left"
            >
              <IconTag className={tag.enabled ? "text-text-purple" : "text-icon-neutralsubtle"} />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">{tag.name}</span>
                <span className="block text-xs text-text-secondary">
                  {[tag.location, TagText_target(tag.action, data)].filter(Boolean).join(" · ")}
                </span>
                <span className="block text-xs text-text-secondary">
                  {!tag.enabled ? "Switched off" : tag.writtenAt == null ? "Not written to a tag yet" : "Ready"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {tags.length === 0 && <Empty>No tags yet.</Empty>}
      {supported && editing == null && <NfcReader />}
      <p className="mt-6 text-xs break-all text-text-secondary" data-testid="nfc-base">
        Tags open {Session_base()}. Open them in the same browser that holds your food log, or its installed app.
      </p>
      {editing != null && <TagSheet tag={editing.tag} isNew={editing.isNew} onClose={() => setEditing(undefined)} />}
    </div>
  );
}
