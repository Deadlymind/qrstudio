/** For buttons that make a file: the second press of a double click would only make it twice. */
export const once =
  (run: () => void) =>
  ({ detail }: { detail: number }): void => {
    if (detail < 2) run();
  };
