"use client";
import { useEffect, useId, useRef, useState } from "react";
import { SceneArt } from "@/draw/scene-art";
import { t } from "@/i18n";
import { NumberField } from "@/parts/controls";
import { weave } from "@/parts/rich";
import { distanceFor, honest } from "@/qr/reach";
import { pathData } from "@/qr/svg";
import { useDesk } from "@/studio/desk";
import { useDistance } from "@/studio/reach-line";
import { widths } from "@/studio/state";
import { distance as distances, measure, setUnits, useUnits, width as printed } from "@/studio/units";
import { useLocale } from "@/use-locale";
import { goat, parrot, person, phoneAt } from "./sprites";
import "./street.css";

const steps: Record<string, number | undefined> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 };

/**
 * A street at true scale, with the code on a wall and someone with a phone. There is
 * only one thing to move, the distance; the code grows with it.
 */
export function Street() {
  useLocale();
  const { doc, edit, reach, shown } = useDesk();
  const { metres, setMetres } = useDistance();
  const units = useUnits();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 1440, height: 470 });
  const grip = useRef<{ x: number; at: number } | null>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const watcher = new ResizeObserver(([entry]) => {
      const { width } = entry.contentRect;
      if (width) setRoom({ width, height: Math.round(Math.min(500, Math.max(300, width * 0.36))) });
    });
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  if (metres === null || reach.pixels === null || !shown.scene) {
    return (
      <section className="street" id="features" aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`}>First the decoder has to read it</h2>
        <p>Then this street shows how far away your code can hang.</p>
      </section>
    );
  }

  const { scene } = shown;
  const [nearest, farthest] = [widths.min, widths.max].map((width) => distanceFor(width / 1000, reach.modules, reach.pixels ?? 1));
  /* The world is drawn in metres. Close by the person walks; once they are at the edge, the street gets smaller instead. */
  const small = room.width < 700;
  const ground = room.height - 58;
  const wall = small ? 62 : Math.max(120, room.width * 0.11);
  const end = room.width - (small ? 58 : 190);
  const most = (ground - 24) / 1.85;
  const edge = (end - wall) / most;
  const scale = metres <= edge ? most : (end - wall) / metres;
  const wide = doc.width / 1000;
  const middle = Math.max(1.5, wide / 2 + 0.3);
  const px = (value: number) => Math.round(value * 100) / 100;
  const across = (value: number) => px(wall + value * scale);
  const up = (value: number) => px(ground - value * scale);

  // How far a drag moves things: like the hand while walking, faster once the street shrinks.
  const steep = 2.4;
  const toPath = (value: number) => (value <= edge ? value * most : edge * most * (1 + Math.log(value / edge) / steep));
  const fromPath = (path: number) => (path <= edge * most ? path / most : edge * Math.exp((path / (edge * most) - 1) * steep));
  const go = (value: number) => setMetres(Math.min(farthest, Math.max(nearest, value)));
  const every = scale > 60 ? 1 : scale > 24 ? 5 : 10;
  const marks = Array.from({ length: Math.floor((room.width - wall) / scale / every) }, (_, at) => (at + 1) * every);
  const figure = (outline: number[], rows: number, value: number, base = 0) => <path d={pathData(outline)} transform={`translate(${across(value)} ${up(base + rows / 10)}) scale(${(scale / 10).toFixed(4)})`} />;
  const shownDistance = measure(honest(distances.out(metres, units)), distances.unit(units));

  return (
    <section className="street" id="features" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} data-user-content="">
        {weave(t("Print it {width} wide and it reads from {distance}."), {
          width: (
            <span className="quantity">
              <NumberField
                label={units === "metric" ? t("Printed width in centimetres") : t("Printed width in inches")}
                value={printed.out(doc.width, units)}
                min={printed.out(widths.min, units)}
                max={printed.out(widths.max, units)}
                onChange={(value) => edit((now) => ({ ...now, width: printed.in(value, units) }), "width")}
              />
              <span>{printed.unit(units)}</span>
            </span>
          ),
          distance: (
            <span className="quantity">
              <NumberField
                label={units === "metric" ? t("Distance in metres") : t("Distance in feet")}
                value={honest(distances.out(metres, units))}
                min={honest(distances.out(nearest, units))}
                max={Math.floor(distances.out(farthest, units))}
                step={0.5}
                onChange={(value) => setMetres(distances.in(value, units))}
              />
              <span>{distances.unit(units)}</span>
            </span>
          ),
        })}
      </h2>
      <div className="street-words">
        <p>Take the person by the hand and walk. The code grows until a phone can read it from there. All of it is drawn to scale, and the figures are those of the code you have made above.</p>
        <button type="button" className="btn-text" onClick={() => setUnits(units === "metric" ? "imperial" : "metric")}>
          {units === "metric" ? "Use inches and feet" : "Use centimetres and metres"}
        </button>
      </div>
      <div
        ref={box}
        className="street-view"
        onPointerDown={(event) => {
          if (event.button) return;
          grip.current = { x: event.clientX, at: toPath(metres) };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (grip.current) go(fromPath(Math.max(1, grip.current.at + event.clientX - grip.current.x)));
        }}
        onPointerUp={() => {
          grip.current = null;
        }}
        onPointerCancel={() => {
          grip.current = null;
        }}
      >
        <svg viewBox={`0 0 ${room.width} ${room.height}`} style={{ aspectRatio: `${room.width} / ${room.height}` }} direction="ltr">
          <g className="street-far" aria-hidden="true">
            {/* The house on whose wall it hangs */}
            <path d={`M${across(-9)} ${up(0)}V${up(8.2)}H${across(Math.max(1.1, wide / 2 + 0.35))}V${up(0)}z`} />
            {[-7.6, -5, -2.4].flatMap((x) => [3.1, 5.6].map((y) => <rect key={`${x}${y}`} className="street-lit" x={across(x)} y={up(y + 1.4)} width={px(1.2 * scale)} height={px(1.4 * scale)} />))}
            {/* A lamp with the parrot on it, a bench, a tree, a bus, and the houses across the square */}
            <path d={`M${across(7.4)} ${up(0)}V${up(4.6)}H${across(6.7)}V${up(4.75)}H${across(7.55)}V${up(0)}z`} />
            {figure(parrot.outline, parrot.height, 7.05, 4.75)}
            <rect className="street-lit" x={across(6.7)} y={up(4.6)} width={px(0.45 * scale)} height={px(0.14 * scale)} />
            <path d={`M${across(9)} ${up(0.45)}H${across(10.6)}V${up(0.36)}H${across(10.45)}V${up(0)}H${across(10.35)}V${up(0.36)}H${across(9.25)}V${up(0)}H${across(9.15)}V${up(0.36)}H${across(9)}z`} />
            <path d={`M${across(13)} ${up(0)}V${up(1.9)}H${across(11.6)}V${up(3.1)}H${across(12.1)}V${up(4.6)}H${across(12.7)}V${up(5.6)}H${across(14.1)}V${up(4.6)}H${across(14.8)}V${up(3.1)}H${across(15.2)}V${up(1.9)}H${across(13.4)}V${up(0)}z`} />
            <path d={`M${across(18)} ${up(0.35)}V${up(3)}H${across(30)}V${up(0.35)}z`} />
            {[18.5, 20.6, 22.7, 24.8, 26.9].map((x) => (
              <rect key={x} className="street-lit" x={across(x)} y={up(2.6)} width={px(1.8 * scale)} height={px(0.95 * scale)} />
            ))}
            {[20, 27.4].map((x) => (
              <circle key={x} cx={across(x)} cy={up(0.48)} r={px(0.48 * scale)} />
            ))}
            <path d={`M${across(34)} ${up(0)}V${up(7)}L${across(37)} ${up(9.6)}L${across(40)} ${up(7)}V${up(0)}zM${across(41)} ${up(0)}V${up(5.6)}H${across(48)}V${up(0)}zM${across(49)} ${up(0)}V${up(11)}H${across(56)}V${up(0)}z`} />
            {[35, 37.8, 42.2, 45, 50.2, 53].map((x) => (
              <rect key={x} className="street-lit" x={across(x)} y={up(4.2)} width={px(1.3 * scale)} height={px(1.5 * scale)} />
            ))}
          </g>
          <g className="street-near" aria-hidden="true">
            <path d={`M0 ${ground}H${room.width}V${room.height}H0z`} className="street-ground" />
            {marks.map((value) => (
              <path key={value} className="street-mark" d={`M${across(value)} ${ground}v${value % 5 ? 8 : 14}`} />
            ))}
            {figure(goat.outline, goat.height, metres + (scale > 100 ? 1.75 : 2.6))}
          </g>
          <path className="street-sight" d={`M${across(metres - 0.05)} ${up(phoneAt.y)}L${across(0)} ${up(middle + wide / 2)}M${across(metres - 0.05)} ${up(phoneAt.y)}L${across(0)} ${up(middle - wide / 2)}`} aria-hidden="true" />
          <g transform={`translate(${across(-wide / 2)} ${up(middle + wide / 2)}) scale(${((wide * scale) / scene.size).toFixed(5)})`} aria-hidden="true">
            {scene.ground ? null : <rect width={scene.size} height={scene.size} fill="#ffd22e" />}
            <SceneArt scene={scene} id="street" />
          </g>
          <text className="street-figure" x={across(0)} y={up(middle + wide / 2) - 12} textAnchor="middle">
            {measure(printed.out(doc.width, units), printed.unit(units))}
          </text>
          <path className="street-line" d={`M${across(0)} ${ground + 30}H${across(metres)}M${across(0)} ${ground + 22}v16M${across(metres)} ${ground + 22}v16`} aria-hidden="true" />
          <text className="street-figure street-distance" x={(across(0) + across(metres)) / 2} y={ground + 37} textAnchor="middle">
            {shownDistance}
          </text>
          <g
            className="street-person"
            role="slider"
            tabIndex={0}
            aria-label={t("Distance to the code")}
            aria-valuemin={honest(nearest)}
            aria-valuemax={Math.floor(farthest)}
            aria-valuenow={metres}
            aria-valuetext={shownDistance}
            aria-orientation="horizontal"
            onKeyDown={(event) => {
              const step = steps[event.key];
              if (event.key === "Home") go(nearest);
              else if (event.key === "End") go(farthest);
              else if (step) go(fromPath(toPath(metres) + step * (event.shiftKey ? 60 : 18)));
              else return;
              event.preventDefault();
            }}
          >
            <rect x={across(metres) - 24} y={up(person.height / 10) - 12} width={px(scale * 0.8) + 40} height={px((person.height / 10) * scale) + 16} fill="transparent" />
            {figure(person.outline, person.height, metres)}
          </g>
        </svg>
      </div>
    </section>
  );
}
