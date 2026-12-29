import type { Agent, News, Photo } from "../server/store.ts";

/**
 * For films and shared screens. Names, words and pictures are taken away as
 * soon as they reach the page, so no part of it can show them by mistake. It
 * holds until the page is loaded again, which `hide` does.
 */
export const hidden = localStorage.getItem("hide") === "yes";

export function hide(yes: boolean) {
  if (yes === hidden) return;
  localStorage.setItem("hide", yes ? "yes" : "no");
  location.reload();
}
addEventListener("storage", ({ key }) => {
  if (key === "hide") location.reload();
});

const numbers = new Map<string, number>();
export function nameOf(name: string) {
  if (!hidden) return name;
  const key = name.toLowerCase();
  if (!numbers.has(key)) numbers.set(key, numbers.size + 1);
  return `Agent ${numbers.get(key)}`;
}

export const photoOf = (photo: Photo): Photo =>
  hidden
    ? {
        ...photo,
        agent: nameOf(photo.agent),
        job: "",
        project: "",
        message: "",
      }
    : photo;

export const agentOf = (agent: Agent): Agent =>
  hidden
    ? {
        ...agent,
        name: nameOf(agent.name),
        job: "",
        doing: "",
        program: undefined,
      }
    : agent;

export function newsOf(news: News): News {
  if (news.kind === "new") return { ...news, photo: photoOf(news.photo) };
  if (news.kind === "back")
    return { ...news, photos: news.photos.map(photoOf) };
  if (news.kind === "agent") return { ...news, agent: agentOf(news.agent) };
  if (news.kind === "left") return { ...news, name: nameOf(news.name) };
  return news;
}

/** Only a few soft colours are left of a picture. */
export async function pictureOf(picture: ImageBitmap) {
  if (!hidden) return picture;
  const { width, height } = picture;
  const few = document.createElement("canvas");
  few.width = 6;
  few.height = Math.max(2, Math.min(12, Math.round((6 * height) / width)));
  const small = few.getContext("2d")!;
  small.imageSmoothingQuality = "high";
  small.drawImage(picture, 0, 0, few.width, few.height);
  picture.close();
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = Math.max(1, Math.round((480 * height) / width));
  const pen = canvas.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  // Half a point is left out at every edge, where it would turn pale.
  pen.drawImage(
    few,
    0.5,
    0.5,
    few.width - 1,
    few.height - 1,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return createImageBitmap(canvas);
}
