import { JSX, useDeferredValue, useState } from "react";
import { Search_foods } from "../foodSearch";
import { Food_forPortion } from "../foods";
import { IFood } from "../types";
import { useNutrition } from "./context";
import { IconStar } from "./icons";
import { MacroLine } from "./macros";
import { Button, Chip, ChipRow, Empty, Field, IconButton } from "./ui";

type IFoodGroup = "all" | "favorites" | "custom" | "imported";
const GROUPS: [IFoodGroup, string][] = [
  ["all", "All"],
  ["favorites", "Favorites"],
  ["custom", "Mine"],
  ["imported", "Imported"],
];

function inGroup(food: IFood, group: IFoodGroup): boolean {
  switch (group) {
    case "favorites":
      return food.favorite === true;
    case "custom":
      return food.origin === "custom";
    case "imported":
      return food.origin === "usda" || food.origin === "off";
    default:
      return true;
  }
}

export function FoodsScreen(): JSX.Element {
  const { data, go, save } = useNutrition();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<IFoodGroup>("all");
  const search = useDeferredValue(query);
  const foods = Search_foods(
    Object.values(data.foods).filter((food) => inGroup(food, group)),
    search,
    { dairyFreeFirst: data.settings.dairyFreeFirst, limit: 100 }
  );
  const star = (food: IFood): void => {
    const value = { ...food, favorite: !food.favorite, updatedAt: Date.now() };
    save([{ store: "foods", key: food.id, value }]);
  };
  return (
    <div className="pb-8">
      <Field
        label="Search foods"
        hideLabel
        name="foods-search"
        type="search"
        placeholder="Search foods"
        value={query}
        onText={setQuery}
      />
      <ChipRow label="Show">
        {GROUPS.map(([id, label]) => (
          <Chip key={id} name={`foods-${id}`} selected={group === id} onClick={() => setGroup(id)}>
            {label}
          </Chip>
        ))}
      </ChipRow>
      <div className="mt-2 flex gap-2">
        <Button name="foods-new" onClick={() => go({ name: "food-edit" })}>
          New food
        </Button>
        <Button name="foods-more" onClick={() => go({ name: "food-data" })}>
          Get more foods
        </Button>
      </div>
      <ul className="mt-2">
        {foods.map((food) => (
          <li key={food.id} className="flex items-center border-b border-border-neutral">
            <button
              type="button"
              data-testid={`food-${food.id}`}
              onClick={() => go({ name: "food-edit", id: food.id })}
              className="min-h-14 min-w-0 flex-1 py-2 text-left"
            >
              <span className="block text-base">{food.name}</span>
              <span className="block text-xs text-text-secondary">
                {[
                  food.brand,
                  food.per === "serving" ? "per serving" : food.per === "100ml" ? "per 100 ml" : "per 100 g",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <MacroLine total={Food_forPortion(food, food.per === "serving" ? { servings: 1 } : { grams: 100 })} />
            </button>
            <IconButton
              name={`food-star-${food.id}`}
              label={food.favorite ? `Remove ${food.name} from favorites` : `Add ${food.name} to favorites`}
              pressed={food.favorite ?? false}
              onClick={() => star(food)}
              className={food.favorite ? "text-text-purple" : "text-icon-neutralsubtle"}
            >
              <IconStar filled={food.favorite} />
            </IconButton>
          </li>
        ))}
      </ul>
      {foods.length === 0 && <Empty>No foods here yet.</Empty>}
    </div>
  );
}
