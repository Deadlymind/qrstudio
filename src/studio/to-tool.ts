/** Brings the tool into view, unless it already fills the middle of the window. */
export function toTool(): void {
  const tool = document.getElementById("studio");
  if (!tool) return;
  const { top, bottom } = tool.getBoundingClientRect();
  const middle = window.innerHeight / 2;
  if (top > middle || bottom < middle) tool.scrollIntoView({ block: "start" });
}
