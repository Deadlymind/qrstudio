import { Fragment, type ReactNode } from "react";

/** Puts elements where a translated sentence has its {placeholders}, in whatever order that language wants them. */
export const weave = (sentence: string, parts: Readonly<Record<string, ReactNode>>): ReactNode[] =>
  sentence.split(/(\{\w+\})/).map((piece, at) => {
    const name = /^\{(\w+)\}$/.exec(piece)?.[1];
    return <Fragment key={at}>{name && name in parts ? parts[name] : piece}</Fragment>;
  });
