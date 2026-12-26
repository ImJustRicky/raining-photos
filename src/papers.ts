/** Card stock. Every agent gets the next one and keeps it. */
export const PAPERS = [
  "#e4472b",
  "#f5b31b",
  "#2a4fc4",
  "#f49ab8",
  "#3e9b57",
  "#8cc6e8",
  "#6b2d5c",
  "#f47c20",
  "#a9dbc0",
  "#6a4330",
  "#b7a3e3",
  "#0f7c80",
  "#efe24a",
  "#9e1b32",
  "#b9bdc1",
  "#26282b",
] as const;

export const paperOf = (index: number) => PAPERS[index % PAPERS.length]!;

/** Black or white ink, whichever reads better on this paper. */
export function inkOn(paper: string) {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((from) => {
    const part = parseInt(paper.slice(from, from + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return 1.05 / (light + 0.05) > (light + 0.05) / 0.05 ? "#ffffff" : "#000000";
}
