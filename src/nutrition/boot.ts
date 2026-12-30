import { NutritionLaunch_clearUrl } from "./launch";
import { INutritionLink } from "./links";
import { Quick_run } from "./session";

export async function Boot_run(link: INutritionLink): Promise<void> {
  await Quick_run(link, "link", true);
  NutritionLaunch_clearUrl();
}
