import { describe, expect, it } from "vitest";
import { readTable } from "@/files/csv";
import type { ContentType } from "@/qr/content";
import { knownHeading, matchColumns, mostRows, nameColumn, readSheet, rowsOf, sampleTable, unsure } from "./rows";

const make = (type: ContentType, text: string, language = "en", say: (text: string) => string = (word) => word) => {
  const table = readTable(text, { knows: knownHeading(say) });
  const mapping = matchColumns(type, table, say);
  return { table, mapping, rows: rowsOf(type, table, mapping, nameColumn(type, table, mapping, say), language) };
};

describe("one code for every row", () => {
  it("works with the sample without any help", () => {
    const { rows } = make("url", sampleTable);
    expect(rows).toHaveLength(9);
    expect(rows.every(({ result }) => result.payload !== null)).toBe(true);
    expect(rows[7]).toMatchObject({ name: "Eaten by the goat", result: { payload: "https://example.com/trees/goat" } });
  });
  it("takes a bare list of links", () => {
    const { rows } = make("url", "example.com/a\nwww.example.com/b\n");
    expect(rows.map(({ name, result }) => [name, result.payload])).toEqual([
      ["example.com/a", "https://example.com/a"],
      ["example.com/b", "https://www.example.com/b"],
    ]);
  });
  it("finds the right column by what stands in it", () => {
    expect(make("url", "Tree;Where\nOak;example.com/oak\nBeech;example.com/beech").mapping).toEqual({ url: 1 });
  });
  it("reads networks the way people write them", () => {
    const { rows } = make("wifi", "Network,Password,Security\nCafé,12345678,wpa2\nGarden,,open\nAttic,,\nCellar,short,WPA");
    expect(rows.map(({ result }) => result.payload)).toEqual(["WIFI:T:WPA;S:Café;P:12345678;;", "WIFI:T:nopass;S:Garden;;", "WIFI:T:nopass;S:Attic;;", null]);
    expect(rows[3].result.errors).toHaveProperty("password");
  });
  it("reads dates and places from a table", () => {
    const { rows } = make("event", "Title,Start,End\nFair,2027-05-16,\nConcert,2027-05-16 9:30,2027-05-16 11:00");
    expect(rows[0].result.payload).toContain("DTSTART;VALUE=DATE:20270516");
    expect(rows[1].values).toMatchObject({ start: "2027-05-16T09:30", end: "2027-05-16T11:00", allDay: "false" });
    const german = make("event", "Titel;Start;End\nFlohmarkt;16.5.2027;\nKonzert;16.05.2027 19:30;16.05.2027 21:00");
    expect(german.rows.map(({ values }) => [values.start, values.end, values.allDay])).toEqual([["2027-05-16T00:00", "2027-05-16T00:00", "true"], ["2027-05-16T19:30", "2027-05-16T21:00", "false"]]);
    expect(make("geo", "Place;Lat;Lng\nBoat;0,5;-1,25").rows[0].result.payload).toBe("geo:0.5,-1.25?q=0.5,-1.25(Boat)");
  });
  it("understands a date wherever it has only one meaning", () => {
    const read = (text: string, language = "en") => {
      const [{ values, result }] = make("event", `Title;Start\nFair;${text}`, language).rows;
      return result.payload && [values.start, values.allDay];
    };
    for (const text of ["2027-05-16 14:30", "2027-05-16T14:30:00", "2027-05-16 2:30 PM", "2027/5/16 2.30 p.m.", "16.5.27 14.30", "16/05/2027 14:30", "5/16/2027 2:30pm", "May 16, 2027 14:30", "16 May 2027, 14:30", "Sun, 16 May 2027 14:30", "2027年5月16日 14:30", "٢٠٢٧-٠٥-١٦ ١٤:٣٠"]) {
      expect(read(text), text).toEqual(["2027-05-16T14:30", "false"]);
    }
    for (const [text, language] of [["2027-05-16"], ["16.5.27"], ["May 16 2027"], ["16. Mai 2027", "de"], ["16 мая 2027 г.", "ru"], ["16-05-2027"]]) expect(read(text, language), text).toEqual(["2027-05-16T00:00", "true"]);
    expect([read("2027-05-16 12:05 am"), read("2027-05-16 12:05 pm")]).toEqual([["2027-05-16T00:05", "false"], ["2027-05-16T12:05", "false"]]);
    // 1 May 2027. Read as a number of its own, "1.5.27" would be the fifth of January.
    expect(read("1.5.27")).toEqual(["2027-05-01T00:00", "true"]);
  });
  it("keeps the moment when a table names the distance to world time", () => {
    const start = (text: string) => make("event", `Title;Start\nFair;${text}`).rows[0].result.payload?.split("\n")[2];
    // Two in the afternoon, five and a half hours ahead of world time: half past eight there.
    expect(["2027-05-16T14:00:00Z", "2027-05-16T14:00+05:30", "2027-05-16 14:00 -0400", "2027-05-16 23:00 UTC-3"].map(start)).toEqual(["DTSTART:20270516T140000Z", "DTSTART:20270516T083000Z", "DTSTART:20270516T180000Z", "DTSTART:20270517T020000Z"]);
  });
  it("asks back when the day and the month can be swapped", () => {
    const starts = (days: string, language = "en") => make("event", `Title;Start\n${days.split(" ").map((day) => `x;${day}`).join("\n")}`, language).rows.map(({ values, result }) => (result.payload ? values.start.slice(0, 10) : result.errors.start));
    expect(starts("05/06/2027")).toEqual(["The day and the month could be swapped. Write it like 2027-05-16."]);
    // One row that can only be read one way settles the others. The fifth of the fifth is the same either way.
    expect(starts("05/06/2027 05/16/2027")).toEqual(["2027-05-06", "2027-05-16"]);
    expect(starts("05/06/2027 16/05/2027")).toEqual(["2027-06-05", "2027-05-16"]);
    expect(starts("05/05/2027")).toEqual(["2027-05-05"]);
    expect(starts("05/06/2027", "fr")).toEqual(["2027-06-05"]);
    expect(starts("05/06/2027", "en-GB")).toEqual(["2027-06-05"]);
  });
  it("puts no moment into a code that does not exist", () => {
    for (const text of ["2027-13-45", "2027-02-30", "31.4.2027", "2027-05-16 25:00", "2027-05-16 14:00 EST", "2027-05-16 14", "27-05-16", "soon", "46523"]) {
      expect(make("event", `Title;Start\nFair;${text}`).rows[0].result, text).toMatchObject({ payload: null, errors: { start: "Write it like 2027-05-16 14:00." } });
    }
  });
  it("takes a time from a column of its own, and an end that is only a time", () => {
    const { rows } = make("event", "Event,Date,Time,End\nFair,2027-05-16,14:00,16:30\nDance,2027-05-16,22:00,2 AM\nWalk,2027-05-17,,\nMarket,2027-05-17,,2027-05-18\nTalk,2027-05-17,9:00,2027-05-17");
    expect(rows.slice(0, 4).map(({ values }) => [values.start, values.end, values.allDay])).toEqual([
      ["2027-05-16T14:00", "2027-05-16T16:30", "false"],
      ["2027-05-16T22:00", "2027-05-17T02:00", "false"],
      ["2027-05-17T00:00", "2027-05-17T00:00", "true"],
      ["2027-05-17T00:00", "2027-05-18T00:00", "true"],
    ]);
    expect(rows[4].result).toMatchObject({ payload: null, errors: { end: "The start has a time, so the end needs one too." } });
    expect(make("event", "Event,Date,Start,End\nFair,2027-05-16,14:00,16:30").rows[0].values).toMatchObject({ start: "2027-05-16T14:00", end: "2027-05-16T16:30" });
  });
  it("never turns a protected network into an open one", () => {
    const text = "Name;Passwort\nHaus;geheim123";
    const guess = make("wifi", text);
    expect(guess.mapping.password).toBe(unsure);
    expect(guess.rows[0].result).toMatchObject({ payload: null, errors: { password: "Choose the column that holds the password." } });
    // Said by hand that there is none, it is an open network.
    expect(rowsOf("wifi", guess.table, { ...guess.mapping, password: -1 }, 0)[0].result.payload).toBe("WIFI:T:nopass;S:Haus;;");
    // Headings in the language of the page are known.
    const german: Record<string, string> = { Password: "Passwort" };
    expect(make("wifi", text, "de", (word) => german[word] ?? word).rows[0].result.payload).toBe("WIFI:T:WPA;S:Haus;P:geheim123;;");
    expect(make("wifi", "SSID\nGarden").rows[0].result.payload).toBe("WIFI:T:nopass;S:Garden;;");
    expect(make("wifi", 'Network,Password,Hidden\nHome," lead space",ja').rows[0].result.payload).toBe("WIFI:T:WPA;S:Home;P: lead space;H:true;;");
  });
  it("names the files after what people call a row", () => {
    expect(make("vcard", "First name,Last name,Title\nMinna,Halftone,Cook").rows[0].name).toBe("Minna Halftone");
    expect(make("wifi", "Network;Kennwort\nHaus;geheim123").rows[0].name).toBe("Haus");
    expect(make("url", "müller.de/karte").rows[0].name).toBe("müller.de/karte");
    expect(make("url", "Wo;Link\nTür;example.com").rows[0].name).toBe("Tür");
  });
  it("tells what is wrong with a row and carries on with the others", () => {
    const { rows } = make("url", "Name,Link\nGood,example.com\nBad,not a link\nEmpty,");
    expect(rows.map(({ result }) => !!result.payload)).toEqual([true, false, false]);
    expect(rows[1].result.errors.url).toBeTruthy();
    expect(rows[2].result.empty).toBe(true);
  });
  it("takes back only a table that is whole", () => {
    const kept = { text: "Name;Link", type: "url", columns: { shape: "url:Name\u0000Link", mapping: { url: 1 }, names: 0 } };
    expect(readSheet(kept)).toEqual(kept);
    expect(readSheet({ ...kept, columns: { shape: 4, mapping: { url: "1" } } })).toEqual({ ...kept, columns: null });
    const heading = { first: "Name;Link", is: false };
    expect(readSheet({ ...kept, heading })).toEqual({ ...kept, heading });
    expect(readSheet({ ...kept, heading: "no" })).toEqual(kept);
    expect(readSheet({ ...kept, type: "fax" })).toBeNull();
    expect(readSheet(undefined)).toBeNull();
  });
  it("stops at a sensible number", () => {
    expect(make("url", Array.from({ length: mostRows + 50 }, (_, at) => `example.com/${at}`).join("\n")).rows).toHaveLength(mostRows);
  });
});
