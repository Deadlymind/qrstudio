import Link from "next/link";
import { LOADOUT_URL, SOURCE_URL } from "./site";

export function Footer() {
  return (
    <footer className="foot">
      <div className="foot-row">
        <p className="foot-promise">Your codes are made on your device and stay there.</p>
        <ul>
          {/* The old single page had its answers here; links to them still arrive. */}
          <li id="privacy">
            <Link href="/privacy/">Privacy</Link>
          </li>
          <li id="faq">
            <Link href="/faq/">FAQ</Link>
          </li>
          <li>
            <a href={SOURCE_URL}>Source on GitHub</a>
          </li>
          <li>
            <a href={LOADOUT_URL}>More free tools</a>
          </li>
        </ul>
      </div>
      <small>QR Code is a registered trademark of DENSO WAVE INCORPORATED. QRStudio is free to use for personal and commercial projects.</small>
    </footer>
  );
}
