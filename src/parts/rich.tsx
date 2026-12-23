import { Fragment, type ReactNode } from "react";

/** A comma after a button could begin the next line. An invisible joiner keeps it with the button. */
const held = (piece: string, at: number) => (at ? piece.replace(/^(?=[\u00a0\u202f]?[\p{Pe}\p{Pf}\p{Po}])/u, "\u2060") : piece);

/** Puts elements where a translated sentence has its {placeholders}, in whatever order that language wants them. */
export const weave = (sentence: string, parts: Readonly<Record<string, ReactNode>>): ReactNode[] =>
  sentence.split(/(\{\w+\})/).map((piece, at) => {
    const name = /^\{(\w+)\}$/.exec(piece)?.[1];
    return <Fragment key={at}>{name && name in parts ? parts[name] : held(piece, at)}</Fragment>;
  });
