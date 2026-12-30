import { JSX, useState } from "react";
import {
  Grocery_groups,
  Grocery_isStaple,
  Grocery_itemText,
  Grocery_text,
  Grocery_toBuy,
  Grocery_toggleStaple,
} from "../grocery";
import {
  GroceryEdit_add,
  GroceryEdit_change,
  GroceryEdit_csv,
  GroceryEdit_find,
  GroceryEdit_remove,
  GroceryEdit_write,
} from "../groceryEdit";
import { IGroceryItem } from "../types";
import { useNutrition } from "./context";
import { DepartmentSheet } from "./departmentSheet";
import { File_download, Share_text, Text_copy } from "./files";
import { GroceryBuilder } from "./groceryBuilder";
import { SavedField } from "./savedField";
import { Button, Empty, Field, Heading, Row, Select, Sheet, Stack, Toggle } from "./ui";

export function GroceryScreen(): JSX.Element {
  const { data, go, save, notify } = useNutrition();
  const list = data.grocery.current;
  const [name, setName] = useState("");
  const [sheet, setSheet] = useState<"build" | "departments" | "share">();
  const [editing, setEditing] = useState<string>();
  const write = (items: IGroceryItem[], text?: string): Promise<boolean> =>
    save([GroceryEdit_write(items, Date.now())], text);
  const add = async (): Promise<void> => {
    const existing = GroceryEdit_find(list, name);
    const known = existing != null && !existing.checked && !existing.have;
    const text = known ? `${existing.name} is already on your list` : undefined;
    if (name.trim() !== "" && (await write(GroceryEdit_add(list, name, data.settings), text))) {
      setName("");
    }
  };
  const buy = list != null ? { ...list, items: Grocery_toBuy(list) } : undefined;
  const have = (list?.items ?? []).filter((item) => item.have);
  const left = (buy?.items ?? []).filter((item) => !item.checked).length;
  const item = list?.items.find((row) => row.key === editing);
  return (
    <div className="pb-8" data-testid="grocery-screen">
      <div className="flex gap-2">
        <Button name="grocery-build" kind="primary" onClick={() => setSheet("build")}>
          Add from recipes
        </Button>
        <Button name="grocery-plan" onClick={() => go({ name: "plan" })}>
          Meal plan
        </Button>
      </div>
      <form
        className="mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <Row>
          <Field label="Add an item" name="grocery-new" value={name} onText={setName} />
          <Button name="grocery-add" disabled={name.trim() === ""} onClick={add}>
            Add
          </Button>
        </Row>
      </form>
      {(list?.items.length ?? 0) === 0 ? (
        <Empty>Your list is empty. Pick recipes, or type what you need.</Empty>
      ) : (
        <>
          <p className="mt-3 text-sm text-text-secondary" data-testid="grocery-left">
            {left} {left === 1 ? "item" : "items"} left to buy
          </p>
          {Grocery_groups(buy, data.settings).map((group) => (
            <section key={group.department} aria-label={group.department}>
              <Heading>{group.department}</Heading>
              {group.items.map((row) => (
                <GroceryRow
                  key={row.key}
                  item={row}
                  onCheck={(checked) => write(GroceryEdit_change(list, row.key, { checked }))}
                  onEdit={() => setEditing(row.key)}
                />
              ))}
            </section>
          ))}
          {have.length > 0 && (
            <section aria-label="Already have">
              <Heading>Already have</Heading>
              {have.map((row) => (
                <div key={row.key} className="flex min-h-12 items-center border-b border-border-neutral">
                  <span className="min-w-0 flex-1 text-text-secondary">{Grocery_itemText(row)}</span>
                  <Button
                    name={`need-${row.key}`}
                    small
                    kind="quiet"
                    onClick={() => write(GroceryEdit_change(list, row.key, { have: false }))}
                  >
                    Need it
                  </Button>
                </div>
              ))}
            </section>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button name="grocery-share" small onClick={() => setSheet("share")}>
              Share or export
            </Button>
            <Button name="grocery-departments" small onClick={() => setSheet("departments")}>
              Departments
            </Button>
            <Button
              name="grocery-clear-checked"
              small
              onClick={() =>
                write(
                  GroceryEdit_remove(list, (row) => !row.checked),
                  "Removed checked items"
                )
              }
            >
              Remove checked
            </Button>
            <Button name="grocery-clear" small kind="danger" onClick={() => write([], "Cleared the list")}>
              Clear list
            </Button>
          </div>
        </>
      )}
      {sheet === "build" && <GroceryBuilder onClose={() => setSheet(undefined)} />}
      {sheet === "departments" && <DepartmentSheet onClose={() => setSheet(undefined)} />}
      {sheet === "share" && buy != null && (
        <Sheet title="Share or export" name="grocery-share-sheet" onClose={() => setSheet(undefined)}>
          <Stack>
            <Button name="share-text" onClick={() => Share_text("Groceries", Grocery_text(buy, data.settings), notify)}>
              Share
            </Button>
            <Button
              name="copy-text"
              onClick={() => Text_copy(Grocery_text(buy, data.settings), notify, "Copied the grocery list")}
            >
              Copy
            </Button>
            <Button
              name="download-text"
              onClick={() => File_download("groceries.txt", Grocery_text(buy, data.settings), "text/plain")}
            >
              Save as text
            </Button>
            <Button
              name="download-csv"
              onClick={() => File_download("groceries.csv", GroceryEdit_csv(buy, data.settings), "text/csv")}
            >
              Save as CSV
            </Button>
          </Stack>
        </Sheet>
      )}
      {item != null && <ItemSheet item={item} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function GroceryRow(props: {
  item: IGroceryItem;
  onCheck: (checked: boolean) => void;
  onEdit: () => void;
}): JSX.Element {
  const { item } = props;
  return (
    <div className="flex items-center gap-2 border-b border-border-neutral">
      <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
        <input
          type="checkbox"
          data-testid={`grocery-item-${item.key}`}
          checked={item.checked ?? false}
          onChange={(event) => props.onCheck(event.target.checked)}
          className="h-6 w-6 shrink-0 accent-[var(--color-button-primarybackground)]"
        />
        <span className={item.checked ? "text-text-secondary line-through" : ""}>
          <span className="block">{Grocery_itemText(item)}</span>
          {item.notes.length > 0 && <span className="block text-xs text-text-secondary">{item.notes.join("; ")}</span>}
          {item.from.length > 0 && <span className="block text-xs text-text-secondary">{item.from.join(", ")}</span>}
        </span>
      </label>
      <Button name={`grocery-edit-${item.key}`} small kind="quiet" label={`Edit ${item.name}`} onClick={props.onEdit}>
        Edit
      </Button>
    </div>
  );
}

function ItemSheet(props: { item: IGroceryItem; onClose: () => void }): JSX.Element {
  const { data, save } = useNutrition();
  const { item } = props;
  const list = data.grocery.current;
  const change = async (next: Partial<IGroceryItem>, text?: string): Promise<void> => {
    await save([GroceryEdit_write(GroceryEdit_change(list, item.key, next), Date.now())], text);
  };
  const move = (department: string): void => {
    const settings = {
      ...data.settings,
      itemDepartments: { ...data.settings.itemDepartments, [item.key]: department },
    };
    save([
      GroceryEdit_write(GroceryEdit_change(list, item.key, { department }), Date.now()),
      { store: "settings", key: "settings", value: settings },
    ]);
  };
  const remove = async (): Promise<void> => {
    const items = GroceryEdit_remove(list, (row) => row.key !== item.key);
    if (await save([GroceryEdit_write(items, Date.now())], `Removed ${item.name}`)) {
      props.onClose();
    }
  };
  return (
    <Sheet title={item.name} name="grocery-item-sheet" onClose={props.onClose}>
      <Stack>
        <SavedField
          label="Name"
          name="grocery-item-name"
          value={item.name}
          onSave={(name) => name.trim() !== "" && change({ name: name.trim() })}
        />
        <Select
          label="Department"
          name="grocery-item-department"
          value={item.department}
          options={[...new Set([...data.settings.departments, item.department])].map((name) => [name, name])}
          onChange={move}
        />
        <Toggle
          name="grocery-item-have"
          label="I already have this"
          checked={item.have ?? false}
          onChange={(have) => change({ have })}
        />
        <Toggle
          name="grocery-item-staple"
          label="Always in my kitchen"
          hint="New lists put it under Already have"
          checked={Grocery_isStaple(item, data.settings)}
          onChange={() =>
            save([{ store: "settings", key: "settings", value: Grocery_toggleStaple(item, data.settings) }])
          }
        />
        <Button name="grocery-item-remove" kind="danger" onClick={remove}>
          Remove from list
        </Button>
      </Stack>
    </Sheet>
  );
}
