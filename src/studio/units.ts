"use client";
import { useSyncExternalStore } from "react";
import { locale } from "@/i18n";

/** Centimetres and metres, or inches and feet. Everything is kept in metric and turned round only for the eye. */
export type Units = "metric" | "imperial";

const key = "qrstudio:units";
const listeners = new Set<() => void>();
const read = (): Units => {
  try {
    return localStorage.getItem(key) === "imperial" ? "imperial" : "metric";
  } catch {
    return "metric";
  }
};
let current: Units | undefined;
const now = () => (current ??= read());

export function setUnits(units: Units): void {
  current = units;
  try {
    localStorage.setItem(key, units);
  } catch {
    // Without storage the choice holds until the page is closed.
  }
  for (const listener of listeners) listener();
}
export const swapUnits = (): void => setUnits(now() === "metric" ? "imperial" : "metric");
/** What it is called to change to the other ones. */
export const swapTitle = (units: Units): string => (units === "metric" ? "Use inches and feet" : "Use centimetres and metres");

export const useUnits = (): Units =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    now,
    () => "metric",
  );

const inch = 25.4;
const foot = 0.3048;

/** Printed widths: millimetres inside, centimetres or inches outside. */
export const width = {
  unit: (units: Units) => (units === "metric" ? "cm" : "in"),
  out: (millimetres: number, units: Units) => Math.round((units === "metric" ? millimetres / 10 : millimetres / inch) * 10) / 10,
  in: (shown: number, units: Units) => Math.round((units === "metric" ? shown * 10 : shown * inch) * 10) / 10,
  /** Rounded up, for "at least". */
  up: (millimetres: number, units: Units) => Math.ceil((units === "metric" ? millimetres / 10 : millimetres / inch) * 10 - 1e-9) / 10,
};
/** Distances: metres inside, metres or feet outside. */
export const distance = {
  unit: (units: Units) => (units === "metric" ? "m" : "ft"),
  out: (metres: number, units: Units) => (units === "metric" ? metres : metres / foot),
  in: (shown: number, units: Units) => (units === "metric" ? shown : shown * foot),
};

/** A number the way the chosen language writes it, with its unit. */
export const measure = (value: number, unit: string): string => `${value.toLocaleString(locale(), { maximumFractionDigits: 2 })}\u00a0${unit}`;
