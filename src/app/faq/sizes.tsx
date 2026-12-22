"use client";
import { measure, useUnits, width } from "@/studio/units";
import { useLocale } from "@/use-locale";

/** Widths in millimetres, worked out while the page was built. */
export type SizeRow = { label: string; widths: readonly (number | null)[] };

export function Sizes({ rows, distances }: { rows: readonly SizeRow[]; distances: readonly number[] }) {
  useLocale();
  const units = useUnits();
  const far = (metres: number) => (units === "metric" ? (metres < 1 ? measure(metres * 100, "cm") : measure(metres, "m")) : measure(Math.round(metres / 0.3048), "ft"));
  return (
    <div className="sizes" tabIndex={0} role="region" aria-label="Smallest widths to print">
      <table>
        <caption>The smallest width at which these codes read, in black on white with medium error correction and the empty border included.</caption>
        <thead>
          <tr>
            <th scope="col" rowSpan={2}>
              What it holds
            </th>
            <th scope="colgroup" colSpan={distances.length}>
              Read from
            </th>
          </tr>
          <tr>
            {distances.map((metres) => (
              <th key={metres} scope="col" data-user-content="">
                {far(metres)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, widths }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {widths.map((millimetres, at) => (
                <td key={distances[at]} data-user-content="">
                  {millimetres === null ? "–" : measure(width.out(millimetres, units), width.unit(units))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
