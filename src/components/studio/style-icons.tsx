import type { CornerDotType, CornerSquareType, DotType } from "@/lib/qr/design";

const PATTERN = [
  [1, 1, 0],
  [0, 1, 1],
  [1, 0, 1],
];

function classyPath(x: number, y: number, s: number, r: number) {
  // Rounded top-left and bottom-right corners only.
  return `M${x + r},${y} H${x + s} V${y + s - r} A${r},${r} 0 0 1 ${x + s - r},${y + s} H${x} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`;
}

export function DotStyleIcon({ type }: { type: DotType }) {
  const s = 11;
  const gap = 1.5;
  const cells: React.ReactNode[] = [];
  PATTERN.forEach((row, r) =>
    row.forEach((on, c) => {
      if (!on) return;
      const x = 3 + c * (s + gap);
      const y = 3 + r * (s + gap);
      const key = `${r}-${c}`;
      switch (type) {
        case "dots":
          cells.push(<circle key={key} cx={x + s / 2} cy={y + s / 2} r={s / 2} />);
          break;
        case "rounded":
          cells.push(<rect key={key} x={x} y={y} width={s} height={s} rx={3} />);
          break;
        case "extra-rounded":
          cells.push(<rect key={key} x={x} y={y} width={s} height={s} rx={5.5} />);
          break;
        case "classy":
          cells.push(<path key={key} d={classyPath(x, y, s, 4)} />);
          break;
        case "classy-rounded":
          cells.push(<path key={key} d={classyPath(x, y, s, 5.5)} />);
          break;
        default:
          cells.push(<rect key={key} x={x} y={y} width={s} height={s} />);
      }
    }),
  );
  return (
    <svg viewBox="0 0 42 42" className="size-9" fill="currentColor" aria-hidden>
      {cells}
    </svg>
  );
}

export function CornerSquareIcon({ type }: { type: CornerSquareType }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 5 } as const;
  let el: React.ReactNode;
  switch (type) {
    case "dot":
      el = <circle cx={21} cy={21} r={16} {...common} />;
      break;
    case "extra-rounded":
      el = <rect x={5} y={5} width={32} height={32} rx={11} {...common} />;
      break;
    case "rounded":
      el = <rect x={5} y={5} width={32} height={32} rx={6} {...common} />;
      break;
    case "classy":
    case "classy-rounded":
      el = <path d={classyPath(5, 5, 32, 12)} {...common} />;
      break;
    case "dots":
      el = <rect x={5} y={5} width={32} height={32} rx={4} {...common} strokeDasharray="4 3" strokeLinecap="round" />;
      break;
    default:
      el = <rect x={5} y={5} width={32} height={32} {...common} />;
  }
  return (
    <svg viewBox="0 0 42 42" className="size-9" aria-hidden>
      {el}
      <rect x={15} y={15} width={12} height={12} rx={type === "dot" || type === "extra-rounded" ? 6 : 1} fill="currentColor" opacity={0.25} />
    </svg>
  );
}

export function CornerDotIcon({ type }: { type: CornerDotType }) {
  let el: React.ReactNode;
  switch (type) {
    case "dot":
      el = <circle cx={21} cy={21} r={9} />;
      break;
    case "rounded":
      el = <rect x={12} y={12} width={18} height={18} rx={4} />;
      break;
    case "extra-rounded":
      el = <rect x={12} y={12} width={18} height={18} rx={7} />;
      break;
    case "classy":
    case "classy-rounded":
      el = <path d={classyPath(12, 12, 18, 7)} />;
      break;
    case "dots":
      el = (
        <g>
          {[0, 1, 2].flatMap((r) =>
            [0, 1, 2].map((c) => <circle key={`${r}${c}`} cx={14 + c * 7} cy={14 + r * 7} r={3} />),
          )}
        </g>
      );
      break;
    default:
      el = <rect x={12} y={12} width={18} height={18} />;
  }
  return (
    <svg viewBox="0 0 42 42" className="size-9" fill="currentColor" aria-hidden>
      <rect x={4} y={4} width={34} height={34} rx={4} fill="none" stroke="currentColor" strokeWidth={3} opacity={0.25} />
      {el}
    </svg>
  );
}
