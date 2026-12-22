import { Posters } from "@/home/posters";
import { Street } from "@/home/street";
import { DEFAULT_DESIGN } from "@/qr/design";
import { fewestPixels } from "@/qr/reach";
import { subjectOf } from "@/qr/subject";
import { Footer } from "@/site/footer";
import { Header } from "@/site/header";
import { SITE_ADDRESS, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/site/site";
import { Studio } from "@/studio/studio";
import { finish } from "@/work/steps";

/** The first code is measured while the page is built, so its honest line is there from the start. */
const subject = subjectOf(`https://${SITE_ADDRESS}`, DEFAULT_DESIGN);
const first = { pixels: subject ? finish(fewestPixels(subject)) : null, modules: subject?.modules ?? 0 };

const about = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "DesignApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires JavaScript",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about) }} />
      <Header />
      <main id="main">
        <Studio address={SITE_ADDRESS} first={first}>
          <Street />
          <Posters />
        </Studio>
      </main>
      <Footer />
    </>
  );
}
