import { JSX, useEffect, useRef, useState } from "react";
import { Barcode_clean, Barcode_find, OPEN_FOOD_FACTS_CREDIT, Off_lookup } from "../foodSources";
import { IFood } from "../types";
import { useNutrition } from "./context";
import { Button, Field, Notice, Sheet, Stack } from "./ui";

interface IDetector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

function createDetector(): IDetector | undefined {
  const host = window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => IDetector };
  return host.BarcodeDetector != null
    ? new host.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] })
    : undefined;
}

export function BarcodeSheet(props: { onFood: (food: IFood) => void; onClose: () => void }): JSX.Element {
  const { data, go, save, store } = useNutrition();
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const [missing, setMissing] = useState<string>();
  const [detector] = useState(createDetector);

  const find = async (raw: string): Promise<void> => {
    setScanning(false);
    const barcode = Barcode_clean(raw);
    if (barcode == null) {
      setMessage("A barcode has 8 to 14 digits.");
      return;
    }
    setCode(barcode);
    const known = Barcode_find(Object.values(data.foods), barcode);
    if (known != null) {
      props.onFood(known);
      return;
    }
    const library = (await store.db.libraryAll()) as IFood[];
    const imported = Barcode_find(library, barcode);
    if (imported != null) {
      await keep(imported);
      return;
    }
    setMissing(barcode);
    setMessage("This barcode isn't on your device yet.");
  };

  const keep = async (food: IFood): Promise<void> => {
    const mine = data.foods[food.id];
    if (mine != null && mine.deletedAt == null) {
      props.onFood(mine);
      return;
    }
    if (await save([{ store: "foods", key: food.id, value: food }])) {
      props.onFood(food);
    }
  };

  const lookUp = async (): Promise<void> => {
    setBusy(true);
    setMessage(undefined);
    try {
      const food = await Off_lookup(window.fetch.bind(window), missing!);
      if (food != null) {
        await keep(food);
      } else {
        setMessage("Open Food Facts doesn't have this barcode, or has no nutrition for it.");
      }
    } catch (error) {
      setMessage(`The lookup didn't work. ${error instanceof Error ? error.message : ""}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Find by barcode" name="barcode-sheet" onClose={props.onClose}>
      <Stack>
        {scanning && detector != null && (
          <Scanner
            detector={detector}
            onCode={find}
            onError={(text) => {
              setScanning(false);
              setMessage(text);
            }}
          />
        )}
        {detector != null && !scanning && (
          <Button
            name="barcode-scan"
            onClick={() => {
              setMessage(undefined);
              setScanning(true);
            }}
          >
            Scan with the camera
          </Button>
        )}
        {detector == null && (
          <p className="text-sm text-text-secondary">This browser can&apos;t scan barcodes. Type the number instead.</p>
        )}
        <Field
          label="Barcode number"
          name="barcode-number"
          inputMode="numeric"
          value={code}
          onText={(value) => {
            setCode(value);
            setMissing(undefined);
          }}
        />
        <Button name="barcode-find" kind="primary" wide disabled={code.trim() === ""} onClick={() => find(code)}>
          Find
        </Button>
        {message != null && <Notice>{message}</Notice>}
        {missing != null && (
          <>
            <Button name="barcode-lookup" wide disabled={busy} onClick={lookUp}>
              {busy ? "Looking it up" : "Look it up online"}
            </Button>
            <p className="text-xs text-text-secondary">
              This sends only the barcode number to {OPEN_FOOD_FACTS_CREDIT}. The result is saved on this device.
            </p>
            <Button name="barcode-new-food" wide onClick={() => go({ name: "food-edit", barcode: missing })}>
              Add it as a new food
            </Button>
          </>
        )}
      </Stack>
    </Sheet>
  );
}

function Scanner(props: {
  detector: IDetector;
  onCode: (code: string) => void;
  onError: (message: string) => void;
}): JSX.Element {
  const video = useRef<HTMLVideoElement>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async (): Promise<void> => {
      if (!active || video.current == null) {
        return;
      }
      const found = await callbacks.current.detector.detect(video.current).catch(() => []);
      if (active && found.length > 0) {
        active = false;
        callbacks.current.onCode(found[0].rawValue);
        return;
      }
      timer = setTimeout(look, 250);
    };
    const start = async (): Promise<void> => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!active || video.current == null) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
        await look();
      } catch {
        if (active) {
          callbacks.current.onError("The camera isn't available. Allow it for this site, or type the number.");
        }
      }
    };
    start();
    return () => {
      active = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);
  return (
    <video
      ref={video}
      muted
      playsInline
      aria-label="Camera view"
      className="h-52 w-full rounded-lg bg-black object-cover"
    />
  );
}
