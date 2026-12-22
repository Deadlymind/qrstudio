import { appManifest } from "@/kit/manifest";
import { SITE_DESCRIPTION } from "@/site/site";

export const dynamic = "force-static";
export default function manifest() {
  return appManifest("qrstudio", { description: SITE_DESCRIPTION, themeColor: "#ffd22e", backgroundColor: "#ffd22e" });
}
