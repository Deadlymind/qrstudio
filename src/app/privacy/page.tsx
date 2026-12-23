import type { Metadata } from "next";
import { DesignNote } from "@/design/DesignSwitch";
import { Footer } from "@/site/footer";
import { Header } from "@/site/header";
import { SOURCE_URL } from "@/site/site";
import "@/site/pages.css";
import { ClearSavedWork } from "./clear";

export const metadata: Metadata = {
  title: "Privacy",
  description: "QRStudio makes codes in your browser. Nothing you type, no logo and no table is sent anywhere, and you can clear what it keeps.",
  alternates: { canonical: "/privacy/" },
};

export default function Privacy() {
  return (
    <>
      <Header />
      <main id="main">
        <div className="page-top">
          <div>
            <h1>It stays with you</h1>
            <p>Everything QRStudio does happens in your browser. There is no account, and no server that your links, passwords, logos or tables could be sent to.</p>
          </div>
        </div>
        <div className="page-body">
          <section className="answer" aria-labelledby="kept">
            <h2 id="kept">What this browser keeps</h2>
            <div>
              <ul>
                <li>The code you are working on, with its logo, so that it is still there when you come back.</li>
                <li>The table you have put in under Many.</li>
                <li>If two tabs held different work, the version of the other one, for two weeks.</li>
                <li>The designs you have saved under a name.</li>
                <li>Your choice of language, of light or dark, and of centimetres or inches.</li>
                <li>A copy of the app itself, so that it opens without a connection.</li>
              </ul>
              <p>All of this lies in the storage of this browser on this device. It is not copied anywhere, so clearing the browser&apos;s data removes it for good.</p>
            </div>
          </section>
          <section className="answer" aria-labelledby="clear">
            <h2 id="clear">Clear it</h2>
            <div>
              <ClearSavedWork />
              <p>Codes that you have downloaded or printed keep working. They hold their content themselves.</p>
            </div>
          </section>
          <section className="answer" aria-labelledby="sent">
            <h2 id="sent">What goes over the network</h2>
            <div>
              <p>Only the files of this site. Like every web server, the one that delivers them sees the address your request comes from. QRStudio adds nothing to that: no analytics, no tracking cookies, no scripts or fonts from other companies.</p>
              <DesignNote />
              <p>If you press “Use my current location”, your browser asks you first, and the answer goes into the fields and nowhere else.</p>
              <p>“Send to…” opens another Loadout app in a new tab and hands the file over inside your browser. It is not uploaded.</p>
            </div>
          </section>
          <section className="answer" aria-labelledby="codes">
            <h2 id="codes">What a code gives away</h2>
            <div>
              <p>Whoever can see a code can read all of it. A Wi-Fi code holds the password in plain letters, a contact code the whole address. Hang it where you would also hang a note with the same words on it.</p>
              <p>A code from QRStudio does not count who scans it. It goes straight to its content, without a stop in between.</p>
            </div>
          </section>
          <section className="answer" aria-labelledby="source">
            <h2 id="source">See for yourself</h2>
            <div>
              <p>The whole source code is open.</p>
              <a className="btn" href={SOURCE_URL}>
                Source on GitHub
              </a>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
