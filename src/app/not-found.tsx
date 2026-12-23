import type { Metadata } from "next";
import Link from "next/link";
import { SceneArt } from "@/draw/scene-art";
import { Fitted } from "@/parts/fitted";
import { encode } from "@/qr/encode";
import { buildScene } from "@/qr/scene";
import { holed } from "@/site/broken";
import { Footer } from "@/site/footer";
import { Header } from "@/site/header";
import { SITE_CODE } from "@/site/site";
import "@/site/pages.css";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

const code = encode(SITE_CODE, holed.errorCorrection);
const scene = code && buildScene(code, holed);

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="lost">
        <div>
          <h1>
            <Fitted words="Page not found">Page not found</Fitted>
          </h1>
          <p>There is a hole here. The code has one too, and still works: scan it and it takes you to the start page.</p>
          <Link className="btn" href="/">
            Go to the start page
          </Link>
        </div>
        {scene ? (
          <svg viewBox={`0 0 ${scene.size} ${scene.size}`} role="img" aria-label="QR code with a hole in the middle">
            <SceneArt scene={scene} id="lost" />
          </svg>
        ) : null}
      </main>
      <Footer />
    </>
  );
}
