import { JSX, useState } from "react";
import { GroceryEdit_moveDepartment } from "../groceryEdit";
import { useNutrition } from "./context";
import { Button, Field, IconButton, Row, Sheet, Stack } from "./ui";

export function DepartmentSheet(props: { onClose: () => void }): JSX.Element {
  const { data, saveSettings } = useNutrition();
  const [name, setName] = useState("");
  const { departments } = data.settings;
  const add = (): void => {
    const next = name.trim();
    if (next !== "" && !departments.includes(next)) {
      saveSettings({ departments: [...departments, next] });
    }
    setName("");
  };
  return (
    <Sheet title="Departments" name="department-sheet" onClose={props.onClose}>
      <Stack>
        <p className="text-sm text-text-secondary">Put them in the order you walk through the store.</p>
        <ul>
          {departments.map((department, index) => (
            <li key={department} className="flex items-center border-b border-border-neutral">
              <span className="min-w-0 flex-1">{department}</span>
              {index > 0 && (
                <IconButton
                  name={`department-up-${index}`}
                  label={`Move ${department} up`}
                  onClick={() =>
                    saveSettings({ departments: GroceryEdit_moveDepartment(data.settings, department, -1) })
                  }
                >
                  ↑
                </IconButton>
              )}
              {index < departments.length - 1 && (
                <IconButton
                  name={`department-down-${index}`}
                  label={`Move ${department} down`}
                  onClick={() =>
                    saveSettings({ departments: GroceryEdit_moveDepartment(data.settings, department, 1) })
                  }
                >
                  ↓
                </IconButton>
              )}
              <IconButton
                name={`department-remove-${index}`}
                label={`Remove ${department}`}
                onClick={() =>
                  saveSettings(
                    { departments: departments.filter((row) => row !== department) },
                    `Removed ${department}`
                  )
                }
              >
                ×
              </IconButton>
            </li>
          ))}
        </ul>
        <Row>
          <Field label="New department" name="department-name" value={name} onText={setName} />
          <Button name="department-add" disabled={name.trim() === ""} onClick={add}>
            Add
          </Button>
        </Row>
      </Stack>
    </Sheet>
  );
}
