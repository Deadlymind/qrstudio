import type { Metadata } from "next";
import { encodeContent } from "@/qr/content";
import { DEFAULT_DESIGN } from "@/qr/design";
import { widthFor } from "@/qr/distance";
import { fewestPixels } from "@/qr/reach";
import { sampleOf } from "@/qr/samples";
import { subjectOf } from "@/qr/subject";
import { Footer } from "@/site/footer";
import { Header } from "@/site/header";
import { finish } from "@/work/steps";
import "@/site/pages.css";
import { questions } from "./questions";
import { Sizes, type SizeRow } from "./sizes";

export const metadata: Metadata = {
  title: "FAQ",
  description: "How large to print a QR code, which file format to choose, whether codes expire, and what logos and colours do to them.",
  alternates: { canonical: "/faq/" },
};

const distances = [0.3, 1, 3, 10] as const;
/** Finer than this no office printer gets the squares: 0.35 mm each. */
const finest = 0.35;

const payload = (type: Parameters<typeof sampleOf>[0]) => encodeContent(type, sampleOf(type).values).payload ?? "";
const contents: readonly { label: string; content: string }[] = [
  { label: "A short link", content: payload("url") },
  { label: "A long link", content: "https://example.com/en/events/2027/spring/flea-market-on-the-square?utm_source=poster&utm_medium=print&utm_campaign=spring-2027" },
  { label: "A Wi-Fi network", content: payload("wifi") },
  { label: "A business card", content: payload("vcard") },
];

/** The same measurement as in the tool. It runs once, while the page is built. */
const rows: SizeRow[] = contents.map(({ label, content }) => {
  const subject = subjectOf(content, DEFAULT_DESIGN);
  const pixels = subject && finish(fewestPixels(subject));
  return {
    label,
    widths: distances.map((metres) => (subject && pixels ? Math.ceil(Math.max(widthFor(metres, subject.modules, pixels) * 1000, finest * subject.modules)) : null)),
  };
});

const about = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: questions.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function Faq() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about) }} />
      <Header />
      <main id="main">
        <div className="page-top">
          <div>
            <h1>Questions, answered</h1>
          </div>
        </div>
        <div className="page-body">
          {questions.map(({ id, q, a }) => (
            <section className="answer" id={id} key={id} aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`}>{q}</h2>
              <div>
                <p>{a}</p>
                {id === "size" ? <Sizes rows={rows} distances={distances} /> : null}
              </div>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}
