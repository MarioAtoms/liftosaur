import { INutritionLink } from "./links";
import { Quick_run } from "./session";

export function Boot_run(link: INutritionLink): Promise<void> {
  return Quick_run(link, "link", true);
}
