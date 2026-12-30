import { JSX, useEffect, useRef, useState } from "react";
import { Field } from "./ui";

const SAVE_AFTER_MS = 600;

export function SavedField(props: {
  label: string;
  name: string;
  value: string;
  type?: string;
  placeholder?: string;
  onSave: (value: string) => void;
}): JSX.Element {
  const { onSave, value, ...rest } = props;
  const [text, setText] = useState(value);
  const waiting = useRef<{ text: string; timer: ReturnType<typeof setTimeout> }>(undefined);
  const save = useRef(onSave);
  save.current = onSave;
  const flush = (): void => {
    if (waiting.current != null) {
      clearTimeout(waiting.current.timer);
      save.current(waiting.current.text);
      waiting.current = undefined;
    }
  };
  useEffect(() => flush, []);
  const change = (next: string): void => {
    setText(next);
    clearTimeout(waiting.current?.timer);
    waiting.current = { text: next, timer: setTimeout(flush, SAVE_AFTER_MS) };
  };
  return <Field {...rest} value={text} onText={change} onBlur={flush} />;
}
