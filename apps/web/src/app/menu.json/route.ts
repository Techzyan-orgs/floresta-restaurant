import { getMenu } from "@/data/menu/repository";
import { menuJson } from "@/lib/menuExport";
import { publicFeed } from "@/lib/server/publicFeed";

/** PUBLIC: the full live menu as JSON, for apps and AI agents (lib/menuExport.ts). */
export function GET() {
  return publicFeed(async () => JSON.stringify(menuJson(await getMenu()), null, 2), "application/json; charset=utf-8");
}
