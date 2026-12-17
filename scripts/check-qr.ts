/**
 * Round-trip check for every QR content type: encode the payload, build the
 * QR matrix the same way the app does, rasterise it and decode it with jsQR.
 * Run with: npm run check:qr
 */
import qrcode from "qrcode-generator";
import jsQR from "jsqr";
import { encodeContent, type ContentType, type ContentValues } from "../src/lib/qr/content.ts";
import { getMatrixInfo, toUtf8ByteString } from "../src/lib/qr/design.ts";

const cases: [ContentType, ContentValues][] = [
  ["url", { url: "example.com/path?q=1" }],
  ["text", { text: "Héllo wörld — 你好 👋 multi-language text" }],
  ["wifi", { ssid: "Café;Net", security: "WPA", password: 'p@ss:w;rd"1', hidden: "true" }],
  ["email", { to: "hello@example.com", subject: "Hi there", body: "Line 1\nLine 2 & more" }],
  ["phone", { phone: "+1 (555) 123-4567" }],
  ["sms", { phone: "+44 7700 900123", message: "On my way!" }],
  ["whatsapp", { phone: "+44 7700 900123", message: "Hello 👋" }],
  ["vcard", { firstName: "Ada", lastName: "Lovelace", org: "Analytical, Engines", title: "Programmer", mobile: "+44 20 7946 0958", email: "ada@example.com", website: "example.com", street: "1 Main St", city: "London", region: "", zip: "N1", country: "UK", note: "Met at; the expo", work: "" }],
  ["geo", { lat: "48.8584", lng: "2.2945", label: "Eiffel Tower" }],
  ["event", { title: "Launch, party", start: "2027-03-10T18:00", end: "2027-03-10T21:30", allDay: "false", location: "HQ", description: "Bring friends" }],
  ["event", { title: "Holiday", start: "2027-12-24T00:00", end: "2027-12-26T00:00", allDay: "true", location: "", description: "" }],
];

const invalid: [ContentType, ContentValues, string][] = [
  ["url", { url: "not a url" }, "url"],
  ["email", { to: "nope@", subject: "", body: "" }, "to"],
  ["wifi", { ssid: "Net", security: "WPA", password: "short", hidden: "false" }, "password"],
  ["geo", { lat: "95", lng: "10", label: "" }, "lat"],
  ["event", { title: "X", start: "2027-03-10T18:00", end: "2027-03-10T17:00", allDay: "false", location: "", description: "" }, "end"],
  ["phone", { phone: "abc" }, "phone"],
];

function decode(payload: string, ecc: "L" | "M" | "Q" | "H"): string | null {
  const data = toUtf8ByteString(payload);
  const qr = qrcode(0, ecc);
  qr.addData(data, /^[0-9]*$/.test(data) ? "Numeric" : /^[0-9A-Z $%*+\-./:]*$/.test(data) ? "Alphanumeric" : "Byte");
  qr.make();
  const n = qr.getModuleCount();
  const scale = 6;
  const quiet = 4;
  const size = (n + quiet * 2) * scale;
  const px = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.isDark(r, c))
        for (let y = 0; y < scale; y++)
          for (let x = 0; x < scale; x++) {
            const i = (((r + quiet) * scale + y) * size + (c + quiet) * scale + x) * 4;
            px[i] = px[i + 1] = px[i + 2] = 0;
          }
  const res = jsQR(px, size, size);
  if (!res) return null;
  return new TextDecoder().decode(new Uint8Array(res.binaryData));
}

let failed = 0;
for (const [type, values] of cases) {
  const { payload, errors } = encodeContent(type, values);
  if (!payload) {
    console.error(`✗ ${type}: no payload`, errors);
    failed++;
    continue;
  }
  for (const ecc of ["L", "H"] as const) {
    getMatrixInfo(payload, ecc);
    const got = decode(payload, ecc);
    if (got !== payload) {
      console.error(`✗ ${type} [${ecc}] round-trip mismatch\n  want: ${JSON.stringify(payload)}\n  got:  ${JSON.stringify(got)}`);
      failed++;
    }
  }
  console.log(`✓ ${type.padEnd(8)} ${JSON.stringify(payload).slice(0, 90)}`);
}
for (const [type, values, field] of invalid) {
  const { payload, errors } = encodeContent(type, values);
  if (payload || !errors[field]) {
    console.error(`✗ ${type}: expected validation error on "${field}"`, { payload, errors });
    failed++;
  } else console.log(`✓ ${type.padEnd(8)} rejects invalid ${field}: ${errors[field]}`);
}
let tooLong = false;
try {
  getMatrixInfo("x".repeat(3000), "H");
} catch {
  tooLong = true;
}
if (!tooLong) {
  console.error("✗ expected overflow for 3000 bytes at H");
  failed++;
} else console.log("✓ overflow detected for oversized content");

if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nAll QR checks passed.");
