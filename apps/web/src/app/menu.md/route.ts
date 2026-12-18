import { getMenu } from "@/data/menu/repository";
import { menuMarkdown } from "@/lib/menuExport";
import { publicFeed } from "@/lib/server/publicFeed";

/** PUBLIC: the full live menu as Markdown, for AI agents and plain-text readers (lib/menuExport.ts). */
export function GET() {
  return publicFeed(async () => menuMarkdown(await getMenu()), "text/markdown; charset=utf-8");
}
