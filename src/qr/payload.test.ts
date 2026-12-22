import { describe, expect, it } from "vitest";
import { CONTENT_TYPES, encodeContent, fitDesignName, normalizePhone, normalizeUrl, readContent, summarizeContent, type ContentType, type ContentValues } from "./content";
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
    expect(normalizeUrl("münchen.de")).toBe("https://münchen.de");
    expect(["soup", "java script:alert(1)", "javascript:alert(1)", "two words.com", ""].map(normalizeUrl)).toEqual([null, null, null, null, null]);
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
  it("keeps only the fields that belong to the kind", () => {
    expect(readContent("phone", { phone: "+44", evil: "x", message: 4 })).toEqual({ phone: "+44" });
    expect(readContent("sms", null)).toEqual({ phone: "", message: "" });
  });
});
