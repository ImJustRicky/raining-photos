---
name: raining-photos
description: Show the person how work is going by dropping pictures and audio onto their Raining Photos page. Use while doing longer work that can be looked at (interfaces, renders, charts, documents, games, videos), after each step worth seeing, and whenever they ask to see progress, screenshots or what the agents are up to.
---

# Raining Photos

The person has a page open where photos of your work fall onto a white floor.
Each agent has paper in its own colour. They look over now and then to see that
things are moving, so a picture says more than a report.

## Share a sound

For audio you made, call `share_progress` with `agent`, a short `message`
and `audio_path` instead of `image_path`. Use the absolute path to an MP3,
M4A, AAC, WAV, Ogg, Opus, FLAC or WebM audio file up to 25 MB. It falls as
a tape. Never share private recordings or music you do not have permission to share.

## Share a photo

Call the `share_progress` tool of the `raining-photos` server:

- `agent`: your name. Pick one that fits your task and never change it, because
  your paper colour hangs on it. Working in parallel? Every agent its own name.
- `job`: what you are working on, in two or three plain words.
- `message`: one plain line on what the picture shows and what is still wrong.
- `image_path`: the absolute path of a PNG, JPEG, WebP, GIF or AVIF.

Without the tool, use the command line. It starts the page if it is off:

```sh
npx -y github:ImJustRicky/raining-photos drop /path/to/picture.png "The first page works" --agent Juniper --job "Shop website"
```

## Say how far you are

The person can open one live list of all agents. Call `report_status` when you
start, when you move on to something else, and when you are done:

- `agent` and `job`: the same as above.
- `message`: what you are doing right now, one plain line.
- `progress`: 0 to 100 for the whole job. Leave it out when you cannot tell.
- `state`: `working`, `waiting` when you need the person, or `done`.

`share_progress` takes `progress` and `state` as well, so a photo needs no
second call. Without the tools:

```sh
npx -y github:ImJustRicky/raining-photos status "Drawing the menu" --agent Juniper --progress 40
```

## When

- After every step that looks different from the one before. In long work that is
  about every 20 to 30 minutes.
- Unfinished work too. Say what is still wrong.
- Before and after, side by side in one picture, when you improved something.
- For work without a picture, send a `message` alone, but only for real news.

## What makes a good photo

- Look at the picture yourself before you share it.
- One picture per step, never a series of frames.
- Take it at the size people really use, and crop away what does not matter.
- Write for somebody who has not read your code: no file names, no jargon.

## Never share

Passwords, keys, tokens, private messages, customer data, or anything else the
person would not leave lying on a desk.
