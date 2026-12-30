import { JSX, useState } from "react";
import { Food_forPortion } from "../foods";
import { OPEN_FOOD_FACTS_CREDIT, Off_readExport, Usda_parse, Usda_search } from "../foodSources";
import { Library_add, Library_clear } from "../library";
import { IFood } from "../types";
import { useNutrition } from "./context";
import { FileButton } from "./fileButton";
import { MacroLine } from "./macros";
import { Button, Field, Heading, Notice, Row, Stack } from "./ui";
import { useLibrary } from "./useLibrary";

const USDA_KEY = "strength_honor_usda_key";

async function* readChunks(file: File): AsyncGenerator<string> {
  let stream: ReadableStream<BufferSource> = file.stream();
  if (file.name.endsWith(".gz")) {
    stream = stream.pipeThrough(new DecompressionStream("gzip"));
  }
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    yield next.value;
  }
}

export function FoodDataScreen(): JSX.Element {
  const { store } = useNutrition();
  const library = useLibrary();
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<string>): Promise<void> => {
    setBusy(true);
    try {
      setMessage({ text: await work() });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "That didn't work.", error: true });
    } finally {
      setBusy(false);
    }
  };
  const importUsda = (file: File): Promise<void> =>
    run(async () => {
      const foods = Usda_parse(await file.text());
      await Library_add(store.db, foods);
      return `Added ${foods.length} USDA foods.`;
    });
  const importOff = (file: File): Promise<void> =>
    run(async () => {
      const result = await Off_readExport(readChunks(file), filter, (kept, read) =>
        setMessage({ text: `Read ${read.toLocaleString()} products and kept ${kept.toLocaleString()}.` })
      );
      await Library_add(store.db, result.foods);
      return `Added ${result.foods.length} products.${result.truncated ? " That is the most the app keeps from one file. Use narrower words to pick others." : ""}`;
    });
  const clear = (): Promise<void> =>
    run(async () => {
      await Library_clear(store.db);
      return "Removed the imported lists. Foods you already used stay.";
    });

  return (
    <div className="pb-8" data-testid="food-data-screen">
      <p className="text-sm">
        The app comes with the foods from the recipe book. Add a bigger list here, and it joins the food search. The
        lists stay on this device.
      </p>
      <p className="mt-2 text-sm text-text-secondary" data-testid="library-count">
        {library.length.toLocaleString()} imported foods
      </p>
      {message != null && <Notice tone={message.error ? "error" : "neutral"}>{message.text}</Notice>}
      <Heading>USDA FoodData Central</Heading>
      <Stack>
        <p className="text-sm">
          Download Foundation Foods or SR Legacy in JSON from{" "}
          <a
            className="text-text-link underline"
            href="https://fdc.nal.usda.gov/download-datasets"
            target="_blank"
            rel="noreferrer"
          >
            the USDA download page
          </a>
          , unzip it, and open the JSON file here.
        </p>
        <FileButton name="usda-file" accept=".json,application/json" disabled={busy} onFile={importUsda}>
          Open a USDA file
        </FileButton>
        <UsdaSearch />
      </Stack>
      <Heading>Open Food Facts</Heading>
      <Stack>
        <p className="text-sm">
          Open an Open Food Facts export (CSV, or .csv.gz). The full file is huge, so type words to keep only matching
          products.
        </p>
        <Field label="Keep products with these words" name="off-filter" value={filter} onText={setFilter} />
        <FileButton name="off-file" accept=".csv,.tsv,.gz,text/csv" disabled={busy} onFile={importOff}>
          Open an Open Food Facts file
        </FileButton>
        <p className="text-xs text-text-secondary">Data from {OPEN_FOOD_FACTS_CREDIT}.</p>
      </Stack>
      {library.length > 0 && (
        <div className="mt-6">
          <Button name="library-clear" kind="danger" small disabled={busy} onClick={clear}>
            Remove imported lists
          </Button>
        </div>
      )}
    </div>
  );
}

function UsdaSearch(): JSX.Element {
  const { data, save } = useNutrition();
  const [key, setKey] = useState(() => window.localStorage.getItem(USDA_KEY) ?? "");
  const [query, setQuery] = useState("");
  const [foods, setFoods] = useState<IFood[]>();
  const [error, setError] = useState<string>();
  const search = async (): Promise<void> => {
    setError(undefined);
    try {
      window.localStorage.setItem(USDA_KEY, key.trim());
      setFoods(await Usda_search(window.fetch.bind(window), query, key.trim()));
    } catch (problem) {
      setFoods(undefined);
      setError(`The search didn't work. ${problem instanceof Error ? problem.message : ""}`);
    }
  };
  return (
    <details className="border-b border-border-neutral">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Search USDA online</summary>
      <div className="pb-4">
        <Stack>
          <p className="text-sm text-text-secondary">
            This sends your search words to USDA and needs your own free API key. The key stays on this device and out
            of backups.
          </p>
          <Field label="Your USDA API key" name="usda-key" value={key} onText={setKey} autoComplete="off" />
          <Row>
            <Field label="Food" name="usda-query" value={query} onText={setQuery} />
            <Button name="usda-search" disabled={key.trim() === "" || query.trim() === ""} onClick={search}>
              Search
            </Button>
          </Row>
          {error != null && <Notice tone="error">{error}</Notice>}
          {foods?.length === 0 && <p className="text-sm">USDA found nothing for that.</p>}
          {foods?.map((food) => (
            <div key={food.id} className="flex items-center gap-2 border-b border-border-neutral py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-sm">{food.name}</span>
                <MacroLine total={Food_forPortion(food, food.per === "serving" ? { servings: 1 } : { grams: 100 })} />
              </span>
              {data.foods[food.id] != null ? (
                <span className="text-sm text-text-secondary">Added</span>
              ) : (
                <Button
                  name={`usda-add-${food.id}`}
                  small
                  onClick={() => save([{ store: "foods", key: food.id, value: food }], `Added ${food.name}`)}
                >
                  Add
                </Button>
              )}
            </div>
          ))}
        </Stack>
      </div>
    </details>
  );
}
