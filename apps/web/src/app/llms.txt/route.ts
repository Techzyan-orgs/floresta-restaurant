import { getMenu } from "@/data/menu/repository";
import { llmsTxt } from "@/lib/menuExport";
import { publicFeed } from "@/lib/server/publicFeed";
import { getStorefrontSettings } from "@/lib/server/storefront";

/** PUBLIC: /llms.txt (llmstxt.org), a short guide to Floresta for AI agents, linking the full menu. */
export function GET() {
  return publicFeed(async () => {
    const [menu, settings] = await Promise.all([getMenu(), getStorefrontSettings()]);
    return llmsTxt(menu, settings.hours);
  }, "text/plain; charset=utf-8");
}
