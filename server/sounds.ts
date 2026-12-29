/** A handful of struck glasses, made from damped sine waves. */
export function glass(note: number) {
  const rate = 22050,
    samples = rate * 16;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const t = (i / rate) % 2,
      phase = 2 * Math.PI * t * note * (1 + Math.floor(i / rate / 2) * 0.013);
    wav.writeInt16LE(
      Math.round(
        9000 *
          Math.min(1, t * 200) *
          Math.exp(-3 * t) *
          (Math.sin(phase) + 0.3 * Math.sin(phase * 2.74)),
      ),
      44 + i * 2,
    );
  }
  return wav;
}
export const sounds = [
  "Sea glass",
  "Amber",
  "Frost",
  "Cobalt",
  "Olive",
  "Quartz",
].map((message, i) => ({
  message,
  agent: i < 3 ? "Juniper" : "Otis",
  job: "Glass studies",
  note: 280 + i * 62,
}));
