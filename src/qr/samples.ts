import type { ContentType, ContentValues } from "./content";

/**
 * Ten codes from one small town, one for each kind of content. They hang on the
 * home page as posters and stand in for a code while its fields are still empty.
 * Every address, number and person is made up: example.com and the 7700 900 numbers
 * are reserved for that.
 */
export type Sample = {
  type: ContentType;
  values: ContentValues;
  /** What the poster says, large and small. */
  headline: string;
  line: string;
  ground: "yellow" | "white" | "ink";
};

export const samples: readonly Sample[] = [
  { type: "url", values: { url: "https://example.com/soup" }, headline: "Soup", line: "Scan for today's. It is leek again.", ground: "yellow" },
  { type: "wifi", values: { ssid: "Slow but kind", security: "WPA", password: "please-be-patient", hidden: "false" }, headline: "Free Wi-Fi", line: "Slow but kind. The code knows the password.", ground: "ink" },
  { type: "vcard", values: { firstName: "Minna", lastName: "Halftone", title: "Piano tuner", mobile: "+44 7700 900614", email: "minna@example.com" }, headline: "Out of tune?", line: "Minna Halftone comes to the piano.", ground: "white" },
  { type: "sms", values: { phone: "+44 7700 900228", message: "KEEP THE GOAT" }, headline: "Keep the goat", line: "Vote by text until Sunday.", ground: "yellow" },
  { type: "event", values: { title: "Flea market", start: "2027-05-16T00:00", end: "2027-05-16T00:00", allDay: "true", location: "Market square" }, headline: "Flea market", line: "Sunday, 16 May. Straight into your calendar.", ground: "white" },
  { type: "phone", values: { phone: "+44 7700 900350" }, headline: "Found: one tuba", line: "Call and hum to prove it is yours.", ground: "ink" },
  { type: "whatsapp", values: { phone: "+44 7700 900461", message: "I have seen Gerald" }, headline: "Lost parrot", line: "Answers to Gerald. Answers back, too.", ground: "yellow" },
  { type: "email", values: { to: "complaints@example.com", subject: "I have a complaint" }, headline: "Moan here", line: "The best ones are read out loud on Fridays.", ground: "white" },
  { type: "geo", values: { lat: "0", lng: "0", label: "Boat party" }, headline: "Boat party", line: "0° north, 0° east. Bring a boat.", ground: "ink" },
  { type: "text", values: { text: "Look behind the third bench. Bring a spoon." }, headline: "Clue 4", line: "Works without a signal, unlike clue 3.", ground: "yellow" },
];

export const sampleOf = (type: ContentType): Sample => samples.find((sample) => sample.type === type) ?? samples[0];
