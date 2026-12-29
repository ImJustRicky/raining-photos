import type { Photo } from "../server/store.ts";
export const audio = new Audio();
audio.volume = 0.65;
export const deck = {
  queue: [] as Photo[],
  current: null as Photo | null,
  error: "",
};
/** Where each tape was wound to when it was last used, in seconds. */
export const spots = new Map<string, number>();
export const url = (photo: Photo) => "/api/pictures/" + photo.id;
export const time = (s: number) =>
  Number.isFinite(s)
    ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0")
    : "–:––";
export function load(photo: Photo | null, queue: Photo[]) {
  if (!photo?.tape) return;
  deck.queue = queue;
  if (deck.current?.id !== photo.id) {
    if (deck.current) spots.set(deck.current.id, audio.currentTime);
    deck.current = photo;
    audio.src = url(photo);
    audio.currentTime = spots.get(photo.id) ?? 0;
  }
  deck.error = "";
}
export function play(photo = deck.current, queue = deck.queue) {
  if (!photo?.tape) return;
  load(photo, queue);
  void audio.play().catch((e) => {
    if (e.name !== "AbortError")
      deck.error = "This browser can’t play this tape. Try WAV or MP3.";
  });
}
export function toggle() {
  if (audio.paused) play();
  else audio.pause();
}
export function skip(step: number) {
  const i = deck.queue.findIndex((p) => p.id === deck.current?.id);
  if (step < 0 && audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const count = deck.queue.length;
  play(deck.queue[(i + step + count) % count]);
}
audio.onended = () => {
  const last = deck.queue.at(-1)?.id === deck.current?.id;
  audio.currentTime = 0;
  if (!last) skip(1);
};
export function stop(id: string) {
  deck.queue = deck.queue.filter((p) => p.id !== id);
  spots.delete(id);
  if (deck.current?.id === id) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    deck.current = null;
    deck.error = "";
  }
}
