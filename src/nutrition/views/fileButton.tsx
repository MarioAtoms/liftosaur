import { JSX, ReactNode, useRef } from "react";
import { Button } from "./ui";

interface IProps {
  name: string;
  accept: string;
  children: ReactNode;
  disabled?: boolean;
  onFile?: (file: File) => void;
  onText?: (text: string) => void;
  onError?: (errors: string[]) => void;
}

export function FileButton(props: IProps): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const read = async (file: File | undefined): Promise<void> => {
    if (file == null) {
      return;
    }
    if (props.onFile != null) {
      props.onFile(file);
      return;
    }
    try {
      const text = await file.text();
      props.onError?.([]);
      props.onText?.(text);
    } catch {
      props.onError?.(["This file couldn't be read."]);
    }
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={props.accept}
        className="hidden"
        data-testid={`${props.name}-input`}
        onChange={(event) => {
          read(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <Button name={props.name} disabled={props.disabled} onClick={() => input.current?.click()}>
        {props.children}
      </Button>
    </>
  );
}
