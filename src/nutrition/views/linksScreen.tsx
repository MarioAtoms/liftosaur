import { JSX, useState } from "react";
import { INutritionLink, Link_build } from "../links";
import { Session_base } from "../session";
import { useNutrition } from "./context";
import { Share_text, Text_copy } from "./files";
import { TagActionFields } from "./tagActionFields";
import { Button, Heading, Stack } from "./ui";
import { ITagAction } from "../types";

type IBuildLink = Exclude<INutritionLink, { type: "invalid" }>;

function linkFor(action: ITagAction): IBuildLink {
  return action.type === "log" ? { ...action, kind: action.kind === "meal" ? undefined : action.kind } : action;
}

const READY: [string, IBuildLink][] = [
  ["Open Today", { type: "open", screen: "today" }],
  ["Log the last item again", { type: "repeat-last" }],
  ["Copy yesterday", { type: "copy-yesterday" }],
  ["Favorite recipes", { type: "open", screen: "favorites" }],
  ["Grocery list", { type: "open", screen: "grocery" }],
];

const GUIDES: { title: string; steps: string[] }[] = [
  {
    title: "App icon shortcuts",
    steps: [
      "Install the app from Chrome's menu with Add to Home screen.",
      "Press and hold the app icon.",
      "Tap Log smoothie, Log rice, Today, Recipes or Grocery list. Drag one to the Home screen to keep it there.",
    ],
  },
  {
    title: "One meal on the Home screen",
    steps: [
      "Make the meal's link above and copy it.",
      "In MacroDroid, add a macro with the trigger Shortcut Launched and the action Open Website. Paste the link.",
      "Press and hold the Home screen, choose Widgets, and drag out MacroDroid's shortcut for that macro.",
    ],
  },
  {
    title: "Quick Settings tile",
    steps: [
      "In MacroDroid, add a macro with the trigger Quick Settings Tile and the action Open Website. Paste the link.",
      "Open Quick Settings, tap the pencil, and drag in the MacroDroid tile you picked.",
    ],
  },
  {
    title: "Samsung Modes and Routines",
    steps: [
      "Open Settings, then Modes and Routines, then Routines, and tap the plus sign.",
      "Under If, choose Start manually, a time or a place.",
      "Under Then, choose Open an app or do an app action, and pick the app shortcut or your MacroDroid shortcut.",
    ],
  },
  {
    title: "Google Assistant or Gemini",
    steps: [
      "Open the Google Home app, then Automations, and tap the plus sign.",
      "Set your own starter phrase.",
      "Add your own action and type: open, then paste the link. Assistant may ask you to unlock the phone.",
    ],
  },
];

export function LinksScreen(): JSX.Element {
  const { notify } = useNutrition();
  const [action, setAction] = useState<ITagAction>();
  const base = Session_base();
  const url = action != null ? Link_build(base, linkFor(action)) : undefined;
  return (
    <div className="pb-8" data-testid="links-screen">
      <p className="text-sm">
        A link logs a meal or opens a screen from any app that can open a web address. It holds only the meal&apos;s id
        and amount.
      </p>
      <Heading>Make a link</Heading>
      <Stack>
        <TagActionFields value={action} onChange={setAction} />
        {url != null && <LinkBox url={url} title="Nutrition link" name="custom-link" />}
      </Stack>
      <Heading>Ready-made links</Heading>
      {READY.map(([title, link]) => {
        const address = Link_build(base, link);
        return (
          <div key={title} className="flex min-h-14 items-center gap-2 border-b border-border-neutral">
            <span className="min-w-0 flex-1">{title}</span>
            <Button name={`copy-${title}`} small onClick={() => Text_copy(address, notify, "Copied the link")}>
              Copy
            </Button>
          </div>
        );
      })}
      <Heading>How to use a link</Heading>
      <p className="text-sm text-text-secondary">
        A web app can&apos;t make its own Android widget, so these use tools on your phone. Menu names can differ a
        little between versions.
      </p>
      {GUIDES.map((guide) => (
        <details key={guide.title} className="border-b border-border-neutral">
          <summary className="flex min-h-14 cursor-pointer items-center font-semibold">{guide.title}</summary>
          <ol className="list-decimal space-y-2 pb-4 pl-6 text-sm">
            {guide.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
      ))}
      <p className="mt-4 text-xs text-text-secondary">
        Open links in the browser that holds your food log, or in the installed app. Another browser has its own, empty
        log.
      </p>
    </div>
  );
}

function LinkBox(props: { url: string; title: string; name: string }): JSX.Element {
  const { notify } = useNutrition();
  return (
    <div className="rounded-lg bg-background-neutral p-3">
      <p className="text-sm break-all" data-testid={props.name}>
        {props.url}
      </p>
      <div className="mt-2 flex gap-2">
        <Button name={`${props.name}-copy`} small onClick={() => Text_copy(props.url, notify, "Copied the link")}>
          Copy
        </Button>
        <Button name={`${props.name}-share`} small onClick={() => Share_text(props.title, props.url, notify)}>
          Share
        </Button>
      </div>
    </div>
  );
}
