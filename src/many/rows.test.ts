import { describe, expect, it } from "vitest";
import { readTable } from "@/files/csv";
import type { ContentType } from "@/qr/content";
import { matchColumns, mostRows, nameColumn, readSheet, rowsOf, sampleTable } from "./rows";

const make = (type: ContentType, text: string) => {
  const table = readTable(text);
  const mapping = matchColumns(type, table);
  return { mapping, rows: rowsOf(type, table, mapping, nameColumn(table, mapping)) };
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
    expect(readSheet({ ...kept, type: "fax" })).toBeNull();
    expect(readSheet(undefined)).toBeNull();
  });
  it("stops at a sensible number", () => {
    expect(make("url", Array.from({ length: mostRows + 50 }, (_, at) => `example.com/${at}`).join("\n")).rows).toHaveLength(mostRows);
  });
});
