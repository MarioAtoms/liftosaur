import semantic from "../../tailwind.semantic.generated.json";

type IColors = { [key: string]: string | IColors };

function flatten(colors: IColors, prefix: string): Record<string, string> {
  return Object.entries(colors).reduce<Record<string, string>>((memo, [name, value]) => {
    const key = `${prefix}-${name}`;
    return typeof value === "string" ? { ...memo, [key]: value } : { ...memo, ...flatten(value, key) };
  }, {});
}

export function NutritionTheme_vars(theme: "light" | "dark"): Record<string, string> {
  return flatten((semantic as unknown as Record<string, IColors>)[theme], "--color");
}
