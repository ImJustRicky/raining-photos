/** Opens somebody else's database, only to read, and only where node can. */
export async function openReadOnly(path: string) {
  // Node says once that this part of it is new. Nobody has to read that.
  const { emitWarning } = process;
  process.emitWarning = () => undefined;
  const { DatabaseSync } = await import("node:sqlite").finally(() => {
    process.emitWarning = emitWarning;
  });
  return new DatabaseSync(path, { readOnly: true });
}
