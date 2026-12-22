import { SceneArt } from "@/draw/scene-art";
import { Fitted } from "@/parts/fitted";
import { CONTENT_TYPE_MAP, encodeContent } from "@/qr/content";
import { DEFAULT_DESIGN, solid, type QRDesign } from "@/qr/design";
import { encode } from "@/qr/encode";
import { samples, type Sample } from "@/qr/samples";
import { buildScene } from "@/qr/scene";
import { StripButtons } from "./strip-buttons";
import { UseSample } from "./use-sample";
import "./posters.css";

const designs: Record<Sample["ground"], QRDesign> = {
  yellow: { ...DEFAULT_DESIGN, transparentBackground: true, quietZone: 0 },
  white: { ...DEFAULT_DESIGN, transparentBackground: true, quietZone: 0 },
  ink: { ...DEFAULT_DESIGN, background: solid("#ffd22e"), quietZone: 3 },
};

/** Ten kinds of content on ten posters. Every code on them is a real one. */
export function Posters() {
  return (
    <section className="bills" id="types" aria-labelledby="types-title">
      <header>
        <h2 id="types-title">Ten things a code can do</h2>
        <p>Seen on the walls of one small town. Point your phone at any of them, or take one as a start for your own.</p>
        <StripButtons strip="posters" />
      </header>
      {/* Scrolls sideways, so it has to be reachable by keyboard. */}
      <ul id="posters" tabIndex={0} aria-label="Ten posters with codes">
        {samples.map((sample) => (
          <Bill key={sample.type} sample={sample} />
        ))}
      </ul>
    </section>
  );
}

function Bill({ sample }: { sample: Sample }) {
  const { type, values, headline, line, ground } = sample;
  const code = encode(encodeContent(type, values).payload ?? "", "M");
  const scene = code && buildScene(code, designs[ground]);
  const kind = CONTENT_TYPE_MAP[type];
  // Good for English until the page has measured the words: the longest word decides.
  const longest = Math.max(...headline.split(" ").map((word) => word.length));
  return (
    <li>
      <article className={`bill bill-${ground}`}>
        <h3 id={`bill-${type}`} style={{ fontSize: `${Math.min(8.4, 25 / (longest + 0.6))}em` }}>
          <Fitted words={headline}>
            {headline}
          </Fitted>
        </h3>
        <p>{line}</p>
        {scene ? (
          <svg viewBox={`0 0 ${scene.size} ${scene.size}`} role="img" aria-label={`${kind.label} QR code`}>
            <SceneArt scene={scene} id={`bill-${type}`} />
          </svg>
        ) : null}
      </article>
      <div className="bill-do">
        <p>{kind.description}</p>
        <UseSample type={type} />
      </div>
    </li>
  );
}
