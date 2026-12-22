import { describe, expect, it } from "vitest";
import { CONTENT_TYPES, encodeContent, fitDesignName, normalizePhone, normalizeUrl, problemOf, readContent, summarizeContent, type ContentType, type ContentValues } from "./content";
import { readDesign, DEFAULT_DESIGN } from "./design";
import { readPayload } from "./payload";
import { read } from "./reader";
import { samples } from "./samples";
import { subjectOf } from "./subject";

const encodeWith = (type: ContentType, values: ContentValues) => encodeContent(type, { ...CONTENT_TYPES.find(({ id }) => id === type)?.defaults, ...values });

describe("ten kinds of content", () => {
  it("each have a poster whose code a decoder reads", () => {
    expect(samples.map(({ type }) => type).sort()).toEqual(CONTENT_TYPES.map(({ id }) => id).sort());
    for (const { type, values } of samples) {
      const { payload, errors } = encodeWith(type, values);
      expect(errors, type).toEqual({});
      const subject = subjectOf(payload ?? "", DEFAULT_DESIGN);
      expect(subject && read(subject.picture)?.text, type).toBe(payload);
    }
  });

  it("come back out of a code into the same fields", () => {
    for (const { type, values } of samples) {
      const { payload } = encodeWith(type, values);
      const found = readPayload(payload ?? "");
      expect(found.type).toBe(type);
      expect(found.exact, type).toBe(true);
      expect(encodeWith(type, found.values).payload).toBe(payload);
    }
  });
});

describe("codes from elsewhere", () => {
  it("are understood in the ways other makers write them", () => {
    expect(readPayload("wifi:S:Caf\\;e;T:WPA2;P:12345678;;")).toMatchObject({ type: "wifi", values: { ssid: "Caf;e", security: "WPA", password: "12345678" }, exact: false });
    expect(readPayload("MATMSG:TO:a@example.com;SUB:Hi;BODY:You;;")).toMatchObject({ type: "email", values: { to: "a@example.com", subject: "Hi", body: "You" } });
    expect(readPayload("https://wa.me/447700900461?text=Hi%20there")).toMatchObject({ type: "whatsapp", values: { phone: "+447700900461", message: "Hi there" }, exact: true });
    expect(readPayload("geo:51.5,-0.1")).toMatchObject({ type: "geo", values: { lat: "51.5", lng: "-0.1" } });
  });
  it("keep the moment of an event that names its time zone", () => {
    // Worked out with .NET's time zones: New York is four hours behind in May and five in January, Kolkata five and a half ahead.
    const event = (start: string, end = "") => encodeWith("event", readPayload(`BEGIN:VEVENT\r\nSUMMARY:Party\r\nDTSTART${start}\r\n${end && `DTEND${end}\r\n`}END:VEVENT`).values).payload;
    expect(event(";TZID=America/New_York:20270516T140000", ";TZID=America/New_York:20270516T150000")).toBe("BEGIN:VEVENT\nSUMMARY:Party\nDTSTART:20270516T180000Z\nDTEND:20270516T190000Z\nEND:VEVENT");
    expect(event(";TZID=America/New_York:20270115T140000")).toContain("DTSTART:20270115T190000Z");
    expect(event(`;TZID="Asia/Kolkata":20270516T140000`)).toContain("DTSTART:20270516T083000Z");
    // A zone nobody knows cannot be reckoned with, so the event stays as it is written.
    const strange = "BEGIN:VEVENT\nSUMMARY:Party\nDTSTART;TZID=Kitchen/Clock:20270516T140000\nEND:VEVENT";
    expect(readPayload(strange)).toMatchObject({ type: "text", values: { text: strange } });
  });
  it("lose nothing that has no field of its own", () => {
    for (const text of ["geo:0,0?q=Main+Street+5,Berlin", "geo:52.52,13.4?q=Main+Street+5", "WIFI:S:Net;P:secret-word;;", "WIFI:T:WPA;S:Net;P:secret-word;R:3;;", "MATMSG:TO:a@example.com;CC:b@example.com;;", "sms:+447700900461?body=Hi&x=1", "geo:52.52,13.4?q=1,2(Elsewhere)"]) {
      expect(readPayload(text)).toMatchObject({ type: "text", values: { text }, exact: true });
    }
    expect(readPayload("geo:52.520,13.40?q=52.52,13.4(Tower)")).toMatchObject({ type: "geo", values: { lat: "52.520", lng: "13.40", label: "Tower" } });
    expect(readPayload("WIFI:S:Net;;")).toMatchObject({ type: "wifi", values: { ssid: "Net", security: "nopass", password: "" } });
  });
  it("stay text when there is more in them than the fields can hold", () => {
    for (const text of ["BEGIN:VCARD\nVERSION:3.0\nN:Halftone;Minna\nBDAY:1980-01-01\nEND:VCARD", "bitcoin:1abc", "Just words", "ftp://", "http://"]) {
      expect(readPayload(text)).toMatchObject({ type: "text", values: { text }, exact: true });
    }
  });
});

describe("fields", () => {
  it("take links the way people type them", () => {
    expect(normalizeUrl("example.com/page")).toBe("https://example.com/page");
    expect(normalizeUrl("example.com:8080/x")).toBe("https://example.com:8080/x");
    expect(["soup", "java script:alert(1)", "javascript:alert(1)", "two words.com", ""].map(normalizeUrl)).toEqual([null, null, null, null, null]);
  });
  it("put a link into the code the way a browser sends it", () => {
    // Slips that a browser forgives and the camera of a phone does not.
    expect(["https:example.com", "https:/example.com/x", "http:///example.com", "https:\\\\example.com\\a", "example.com/a b"].map(normalizeUrl)).toEqual(["https://example.com", "https://example.com/x", "http://example.com", "https://example.com/a", "https://example.com/a%20b"]);
    // An address may only hold ASCII. The forms on the right come from .NET's IdnMapping and EscapeDataString.
    expect(normalizeUrl("müller.de")).toBe("https://xn--mller-kva.de");
    expect(normalizeUrl("https://müller.de/straße#ß")).toBe("https://xn--mller-kva.de/stra%C3%9Fe#%C3%9F");
    expect(normalizeUrl("https://пример.рф/путь")).toBe("https://xn--e1afmkfd.xn--p1ai/%D0%BF%D1%83%D1%82%D1%8C");
    expect(normalizeUrl("https://ar.wikipedia.org/wiki/رمز")).toBe("https://ar.wikipedia.org/wiki/%D8%B1%D9%85%D8%B2");
    // What is right already stays letter by letter.
    for (const link of ["HTTPS://EXAMPLE.COM/A", "https://example.com", "https://example.com/a?b=c&d=%20#e", "https://example.com/;x=1,2/(a)*'!~", "http://127.0.0.1:3000/", "http://[::1]/"]) expect(normalizeUrl(link)).toBe(link);
    // A price is no address, although a browser would make 1.0.0.5 of it.
    expect(["1.5", "3.50", "http://1.2.3", "https://2130706433"].map(normalizeUrl)).toEqual([null, null, null, null]);
    // Somebody's mail address would open the start page of their provider.
    expect(normalizeUrl("minna@example.com")).toBeNull();
  });
  it("take digits of every script", () => {
    expect(normalizePhone("+٤٤ ٧٧٠٠ ٩٠٠١٢٣")).toBe("+447700900123");
    expect(normalizePhone("०१७१ १२३४५६७")).toBe("01711234567");
    expect(encodeWith("geo", { lat: "٤٨٫٨٥٨٤", lng: "۲٫۲۹۴۵" }).payload).toBe("geo:48.8584,2.2945");
  });
  it("take a place the way maps and people write it", () => {
    expect(encodeWith("geo", { lat: "48,8584", lng: "2,2945" }).payload).toBe("geo:48.8584,2.2945");
    expect(encodeWith("geo", { lat: "33.8688° S", lng: "E 151.2093" }).payload).toBe("geo:-33.8688,151.2093");
    // 48° 51' 30.24" = 48 + 51/60 + 30.24/3600 = 48.8584
    expect(encodeWith("geo", { lat: `48°51'30.24"N`, lng: `2°17′40.2″W` }).payload).toBe("geo:48.8584,-2.2945");
    expect(encodeWith("geo", { lat: "0x10", lng: "1e1" }).errors).toEqual({ lat: "Write it as a number, e.g. 48.8584.", lng: "Write it as a number, e.g. 2.2945." });
    expect(encodeWith("geo", { lat: "91", lng: "-181" }).errors).toEqual({ lat: "Latitude must be between -90 and 90.", lng: "Longitude must be between -180 and 180." });
    expect(encodeWith("geo", { lat: "48.8" }).errors).toEqual({ lng: "Write it as a number, e.g. 2.2945." });
  });
  it("know what a wireless network can be called", () => {
    // 32 bytes at most: 16 letters with two bytes each still fit, 17 do not.
    expect(encodeWith("wifi", { ssid: "Ä".repeat(16), password: "12345678" }).payload).toBe(`WIFI:T:WPA;S:${"Ä".repeat(16)};P:12345678;;`);
    expect(encodeWith("wifi", { ssid: "Ä".repeat(17), password: "12345678" }).errors).toHaveProperty("ssid");
    const key = "0123456789abcdef".repeat(4);
    expect(encodeWith("wifi", { ssid: "x", password: key }).payload).toBe(`WIFI:T:WPA;S:x;P:${key};;`);
    expect(encodeWith("wifi", { ssid: "x", password: `${key.slice(0, 63)}g` }).errors).toHaveProperty("password");
  });
  it("end the lines of an email as the standard asks", () => {
    expect(encodeWith("email", { to: "a@example.com", body: "One\nTwo\r\nThree" }).payload).toBe("mailto:a@example.com?body=One%0D%0ATwo%0D%0AThree");
    expect(readPayload("mailto:a@example.com?body=One%0D%0ATwo")).toMatchObject({ type: "email", values: { body: "One\nTwo" }, exact: true });
  });
  it("refuse a day that does not exist", () => {
    expect(encodeWith("event", { title: "Fair", start: "2027-02-30T00:00", end: "2027-02-30T00:00", allDay: "true" }).errors).toHaveProperty("start");
    expect(encodeWith("event", { title: "Fair", start: "2027-04-31T10:00", end: "2027-05-01T10:00" }).errors).toHaveProperty("start");
    expect(encodeWith("event", { title: "Fair", start: "2028-02-29T00:00", end: "2028-02-29T00:00", allDay: "true" }).payload).toContain("DTSTART;VALUE=DATE:20280229\nDTEND;VALUE=DATE:20280301");
  });
  it("tidy phone numbers and refuse what is none", () => {
    expect(normalizePhone("+44 (0) 7700 900-123")).toBe("+447700900123");
    expect(["12", "call me", "+44 7700 900123 ext 4", "1234567890123456"].map(normalizePhone)).toEqual([null, null, null, null]);
  });
  it("put nothing into the address of an email that would start the subject", () => {
    expect(encodeWith("email", { to: "a?b&c@example.com", subject: "1 & 2" }).payload).toBe("mailto:a%3Fb%26c@example.com?subject=1%20%26%202");
  });
  it("end an all-day event on the day after", () => {
    expect(encodeWith("event", { title: "Fair", start: "2027-05-16T00:00", end: "2027-05-16T00:00", allDay: "true" }).payload).toContain("DTSTART;VALUE=DATE:20270516\nDTEND;VALUE=DATE:20270517");
    expect(encodeWith("event", { title: "Fair", start: "2027-05-16T10:00", end: "2027-05-16T09:00" }).errors).toHaveProperty("end");
  });
  it("ask only for what is missing", () => {
    expect(encodeWith("wifi", { ssid: "Home" }).errors).toHaveProperty("password");
    expect(encodeWith("wifi", { ssid: "Home", security: "nopass" }).payload).toBe("WIFI:T:nopass;S:Home;;");
    expect(encodeWith("vcard", {})).toEqual({ payload: null, errors: {}, empty: true });
  });
  it("say how much fits into a field, in any language", () => {
    const say = (text: string, { count }: { count: number }) => `${text.replace("{count}", String(count))} (${count})`;
    const long = encodeContent("event", { title: "x".repeat(121), start: "", end: "" });
    expect(problemOf("event", long, say)).toBe("Use at most 120 characters. (120)");
    expect(problemOf("event", long, say, "start")).toMatch(/^Pick a start date and time\./);
    expect(problemOf("event", long, say, "location")).toBeUndefined();
    expect(problemOf("text", encodeContent("text", { text: "soup" }), say)).toBeUndefined();
  });
  it("name a design without cutting a character in half", () => {
    expect(fitDesignName(`${"a".repeat(79)}🎷`)).toBe("a".repeat(79));
    expect(summarizeContent("wifi", { ssid: "Slow but kind" })).toBe("Wi-Fi: Slow but kind");
  });
});

describe("what a browser had stored", () => {
  it("becomes a whole and safe design again", () => {
    expect(readDesign(null)).toEqual(DEFAULT_DESIGN);
    expect(readDesign({ dotsType: "stars", quietZone: 99, size: "huge", logo: "https://example.com/x.png", dotsFill: { color: "red", mode: "linear" } })).toEqual({
      ...DEFAULT_DESIGN,
      quietZone: 10,
      dotsFill: { ...DEFAULT_DESIGN.dotsFill, mode: "linear" },
    });
  });
  it("gives a logo its own shape back, whatever was noted about it", () => {
    // The first 24 bytes of a PNG hold its width and height: here 512 by 160.
    const png = (width: number, height: number) => {
      const head = new Uint8Array(33);
      head.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
      new DataView(head.buffer).setUint32(16, width);
      new DataView(head.buffer).setUint32(20, height);
      return `data:image/png;base64,${btoa(String.fromCharCode(...head))}`;
    };
    // The first version of the app noted no shape, and what was saved again since then holds a wrong one.
    expect(readDesign({ logo: png(512, 160) }).logoShape).toBeCloseTo(3.2, 6);
    expect(readDesign({ logo: png(160, 512), logoShape: 1 }).logoShape).toBeCloseTo(0.3125, 6);
    expect(readDesign({ logo: "data:image/webp;base64,AAAA", logoShape: 2 }).logoShape).toBe(2);
    expect(readDesign({ logo: "data:image/png;base64,broken", logoShape: 2 }).logoShape).toBe(2);
    expect(readDesign({}).logoShape).toBe(1);
  });
  it("keeps only the fields that belong to the kind", () => {
    expect(readContent("phone", { phone: "+44", evil: "x", message: 4 })).toEqual({ phone: "+44" });
    expect(readContent("sms", null)).toEqual({ phone: "", message: "" });
  });
});
