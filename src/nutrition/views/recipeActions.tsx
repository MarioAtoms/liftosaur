import type { JSX } from "react";
import { Backup_exportRecipe } from "../backup";
import { Diary_entriesFor, Diary_refreshed } from "../diary";
import { Link_build } from "../links";
import { Draft_deleteWrites, Draft_original } from "../recipeDraft";
import { Recipe_displayName, Recipe_duplicate } from "../recipes";
import { Session_base } from "../session";
import { INutritionWrite, IRecipe } from "../types";
import { useNutrition } from "./context";
import { File_download, Share_text } from "./files";
import { Button, Heading } from "./ui";

export function RecipeActions(props: { recipe: IRecipe; changed: boolean; onDeleted: () => void }): JSX.Element {
  const { data, go, back, save, notify, newId } = useNutrition();
  const { recipe } = props;
  const write = (value: IRecipe, text: string): Promise<boolean> =>
    save([{ store: "recipes", key: value.id, value: { ...value, updatedAt: Date.now() } }], text);
  const duplicate = async (): Promise<void> => {
    const copy = Recipe_duplicate(recipe, newId(), Date.now());
    if (await write(copy, `Made ${copy.name}`)) {
      go({ name: "recipe", id: copy.id });
    }
  };
  const remove = async (): Promise<void> => {
    if (await save(Draft_deleteWrites(data, recipe, Date.now()), `Deleted ${Recipe_displayName(recipe)}`)) {
      if (recipe.versionOf != null) {
        props.onDeleted();
      } else {
        back();
      }
    }
  };
  const past = Diary_entriesFor(data, "recipe", recipe.id);
  const updatePast = (): void => {
    const writes = past.flatMap((entry): INutritionWrite[] => {
      const value = Diary_refreshed(entry, data);
      return value != null ? [{ store: "logs", key: entry.id, value }] : [];
    });
    save(writes, `Updated ${writes.length} past ${writes.length === 1 ? "entry" : "entries"}`);
  };
  const link = (type: "log" | "open"): string =>
    type === "log"
      ? Link_build(Session_base(), { type: "log", kind: "recipe", id: recipe.id })
      : Link_build(Session_base(), { type: "open", screen: "recipe", id: recipe.id });
  const original = Draft_original(recipe);
  return (
    <>
      <Heading>More</Heading>
      <div className="flex flex-wrap gap-2">
        <Button name="recipe-edit" small onClick={() => go({ name: "recipe-edit", id: recipe.id })}>
          Edit
        </Button>
        <Button name="recipe-duplicate" small onClick={duplicate}>
          Duplicate
        </Button>
        <Button name="recipe-link" small onClick={() => Share_text(recipe.name, link("log"), notify)}>
          Share log link
        </Button>
        <Button name="recipe-open-link" small onClick={() => Share_text(recipe.name, link("open"), notify)}>
          Share recipe link
        </Button>
        <Button
          name="recipe-export"
          small
          onClick={() => File_download(`${recipe.id}.json`, JSON.stringify(Backup_exportRecipe(data, recipe), null, 2))}
        >
          Export file
        </Button>
        {past.length > 0 && (
          <Button name="recipe-update-past" small onClick={updatePast}>
            Update {past.length} past {past.length === 1 ? "entry" : "entries"}
          </Button>
        )}
        {props.changed && original != null && (
          <Button name="recipe-restore" small onClick={() => write(original, "Restored the original recipe")}>
            Restore original
          </Button>
        )}
        {recipe.versionOf == null && (
          <Button
            name="recipe-archive"
            small
            onClick={() =>
              write(
                { ...recipe, archived: !recipe.archived },
                recipe.archived ? "Moved out of the archive" : `Archived ${recipe.name}`
              )
            }
          >
            {recipe.archived ? "Unarchive" : "Archive"}
          </Button>
        )}
        <Button name="recipe-delete" small kind="danger" onClick={remove}>
          Delete
        </Button>
      </div>
    </>
  );
}
