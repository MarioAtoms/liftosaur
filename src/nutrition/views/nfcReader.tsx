import { JSX, useEffect, useRef, useState } from "react";
import { NutritionLaunch_assetBase } from "../launch";
import { INdefReadingEvent, Nfc_factory, Nfc_listen, Nfc_parse, Nfc_readOnce } from "../nfc";
import { Quick_run, Session_base } from "../session";
import { useNutrition } from "./context";
import { Button, Heading, Notice, Stack } from "./ui";

export function NfcReader(): JSX.Element {
  const { data } = useNutrition();
  const [reading, setReading] = useState(false);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const stop = useRef<(() => void) | undefined>(undefined);
  const single = useRef<AbortController>(undefined);
  useEffect(
    () => () => {
      stop.current?.();
      single.current?.abort();
    },
    []
  );

  const parse = (event: INdefReadingEvent): ReturnType<typeof Nfc_parse> =>
    Nfc_parse(event, Session_base(), NutritionLaunch_assetBase());

  const readOne = async (): Promise<void> => {
    single.current = new AbortController();
    setReading(true);
    setMessage({ text: "Hold the phone against the tag." });
    const result = await Nfc_readOnce(Nfc_factory(), { signal: single.current.signal });
    setReading(false);
    if (!result.success) {
      setMessage({ text: result.error.message, error: true });
      return;
    }
    const read = parse(result.data);
    if (read.type === "empty") {
      setMessage({ text: "This tag has no link on it." });
    } else if (read.type === "foreign") {
      setMessage({
        text: `This tag holds a link from somewhere else, so nothing was opened: ${read.url.slice(0, 120)}`,
      });
    } else {
      const tag = read.link.type === "tag" ? data.tags[read.link.id] : undefined;
      setMessage({ text: tag != null ? `This is ${tag.name}. Nothing was logged.` : `This tag holds ${read.url}` });
    }
  };

  const toggle = async (): Promise<void> => {
    if (listening) {
      stop.current?.();
      setListening(false);
      setMessage(undefined);
      return;
    }
    const result = await Nfc_listen(
      Nfc_factory(),
      (event) => {
        const read = parse(event);
        if (read.type === "link") {
          Quick_run(read.link, "nfc", false);
        } else {
          setMessage({ text: "That tag isn't from this app, so nothing was logged." });
        }
      },
      (error) => setMessage({ text: error.message, error: true })
    );
    if (result.success) {
      stop.current = result.data;
      setListening(true);
      setMessage({ text: "Ready. Tap your tags while this screen is open." });
    } else {
      setMessage({ text: result.error.message, error: true });
    }
  };

  return (
    <section>
      <Heading>Use a tag now</Heading>
      <Stack>
        <Button name="nfc-read" disabled={reading || listening} onClick={readOne}>
          Read a tag without logging
        </Button>
        <Button name="nfc-listen" disabled={reading} onClick={toggle}>
          {listening ? "Stop listening" : "Log tags while this screen is open"}
        </Button>
        {message != null && (
          <Notice name="nfc-message" tone={message.error ? "error" : "neutral"}>
            {message.text}
          </Notice>
        )}
      </Stack>
    </section>
  );
}
