# Raining Photos

**Watch your coding agents work.** Every picture they make falls onto a white
floor on your computer, on paper in the agent's own colour. One list shows who is
running, what they are doing, and who needs you.

![Photos fall onto a white floor, get picked up, tidied and thrown](docs/rain.gif)

It finds Claude Code, Codex, Cursor, OpenCode, Gemini CLI, Copilot CLI and the
threads in T3 Code by itself. Everything stays on your computer.

## Start

You need [Node](https://nodejs.org) 20.11 or newer.

```sh
npx -y github:ImJustRicky/raining-photos setup
```

That opens the page at http://localhost:7246 (R A I N on a phone keypad). Agents
that are already running show up within seconds.

After a restart of the computer, the page comes back when an agent shares
something, or with `node ~/.raining-photos/app/dist/rain.js open`.

Only want to see it first? This drops ten made-up photos and six tapes and connects nothing:

```sh
npx -y github:ImJustRicky/raining-photos demo
```

## Tapes and the Player

Drop or paste a sound on the floor. Pick up the tape to play it. A new tape
never starts on its own, even with **Bring new ones close** turned on.

![Six tapes on the oak shelf](docs/tapes.jpg)

Press **C** for **Tapes**. Each agent has its own colour. The date and time
are on the spine. Open a case and press Play, drag across the sound to seek or
save a copy. **Clear the floor** leaves the tapes here. **Delete** takes one
off the shelf too.

![An open cassette with its waveform](docs/cassette.jpg)

Open **Player** in the bar or press **P**. The tape you picked goes inside.
You can also drag a tape from the floor to **Player**. Press Play to listen.

![The cassette player and its headphones](docs/player.jpg)

The player is a machine, not a film of one. A motor turns a belt, the belt a
heavy flywheel, and the flywheel pulls the tape. What you hear is what passes
the head: it bends when the tape starts and stops, and at the end the pull of
the tape springs the key. Take hold of anything: keys, lid, volume, plug, cups,
the cassette. Drag an edge of the body to turn it, up or down to roll it over,
and the empty floor to look from elsewhere. Pinch or scroll to go closer.
**Open back** takes out the screws, so you can watch it run.

![The player with its back off](docs/works.jpg)

| Do this                      | Key              |
| ---------------------------- | ---------------- |
| Play, or stop                | Space            |
| Wind back, or forward        | left/right       |
| Volume                       | up/down          |
| Stop                         | S                |
| Open or shut the lid         | E                |
| Next tape                    | N                |
| Side B, which is empty       | O                |
| Turn the player over         | V                |
| Take the back off, or put on | B                |
| Pull the plug: small speaker | H                |
| Sounds of the machine itself | M                |
| Counter to zero              | 0                |
| Look from elsewhere, closer  | Shift+arrows, +− |

[Watch the short film](docs/tapes.mp4)

MP3, M4A, AAC, WAV, Ogg, Opus, FLAC and WebM audio work up to 25 MB per file.
Playback depends on the browser. Short recordings up to six minutes get a
waveform when the browser can decode them. Longer ones have a seek bar.
The demo sounds are made in `server/sounds.ts`.

## See who is working

![The list of agents, with progress bars](docs/agents.jpg)

Press **Agents** in the bar. Whoever needs you is on top. Click an agent to see
only its photos.

- **Title and current step** come from the log each program already keeps.
- **The bar** shows how much of its own plan an agent has finished, or the number
  it reports. Agents without either have no bar.
- **The tab says who needs you**, also while you look at something else. For a
  desktop notification, open **Settings** under the list and turn it on once.
- **T3 Code** needs no setup. Its running threads are in the list, with their
  titles, whatever program they use.

Waiting for permission is not in the logs, so each program needs its own way:

| Program                 | Seen when it waits for permission?               |
| ----------------------- | ------------------------------------------------ |
| Claude Code             | yes                                              |
| Codex                   | yes, after you allow the hook once with `/hooks` |
| OpenCode 2              | yes                                              |
| Threads in T3 Code      | yes                                              |
| Gemini CLI, Copilot CLI | no, they still count as working                  |
| Cursor                  | no, it still counts as working                   |

`setup` adds that hook to Codex and a small plugin to OpenCode, and says so.
`remove` takes both away.

| Program     | Found by itself      | Connected by `setup` | Tried with             |
| ----------- | -------------------- | -------------------- | ---------------------- |
| Claude Code | yes, subagents too   | yes, with the skill  | real sessions          |
| Codex       | yes                  | yes, with the skill  | real sessions          |
| OpenCode    | yes, with Node 22.13 | yes                  | real sessions          |
| Cursor      | yes                  | yes                  | real sessions          |
| Gemini CLI  | yes                  | yes                  | sample logs only       |
| Copilot CLI | yes                  | yes                  | sample logs only       |
| VS Code     | no                   | yes                  | not tried              |
| Windsurf    | no                   | yes                  | not tried              |
| Others      | no                   | by hand, see below   | any that can speak MCP |

So far it has only been used on macOS. Linux and Windows should work; please open
an issue if they do not.

## Albums

![A ring binder for every agent, on an oak shelf](docs/shelf.jpg)

Press **Albums**. Every agent has its own binder with all of its photos, their
days and times, also those you cleared from the floor. Click one to open it, turn
the pages with the arrows or the mouse wheel, and click a photo to see it close.

![An open album](docs/album.jpg)

## Play with the photos

![All photos in tidy rows](docs/tidy.jpg)

| Do this                 | With                                    |
| ----------------------- | --------------------------------------- |
| Look closely            | click a photo, or the left/right arrows |
| Put it down             | click again, or Escape                  |
| Throw it                | drag                                    |
| Agents                  | A                                       |
| Tidy up                 | T                                       |
| Albums                  | B                                       |
| Toss everything         | R                                       |
| Save the photo you hold | S                                       |
| Throw it away           | Delete                                  |
| Fireworks, on any day   | X                                       |
| Hide names and pictures | H                                       |
| Add your own            | drop or paste a picture or sound        |

![The new year, written in fireworks over the photos](docs/new-year.jpg)

In December it snows while agents work: the more of them, the more snow. When all
are done, it stops. At midnight on New Year, by your own clock, there are
fireworks. Both can be turned off in **Settings** under the list of agents.

Photos cannot leave the screen. **Clear the floor** can be undone with **Bring
back**.

## How photos get there

1. **By themselves.** When an agent looks at a picture, that picture falls. At
   most one per agent every 20 minutes. The switch is under the list of agents.
2. **Shared by the agent.** `setup` adds a small MCP server and a skill that tells
   agents to share one good picture per real step, with a line about it. Sessions
   you start after `setup` have it.
3. **From anything else**, with the command line, a folder or a web request.

### Only the Claude Code plugin

```text
/plugin marketplace add ImJustRicky/raining-photos
/plugin install raining-photos@raining-photos
```

### Any agent that speaks MCP

`setup` prints this with the right paths for your computer:

```json
{
  "mcpServers": {
    "raining-photos": {
      "command": "npx",
      "args": ["-y", "github:ImJustRicky/raining-photos", "mcp"]
    }
  }
}
```

Over HTTP it is `http://localhost:7246/mcp`. The tools:

| Tool             | What it does                                   |
| ---------------- | ---------------------------------------------- |
| `share_progress` | drops a picture, tape or note                  |
| `report_status`  | says what the agent does now and how far it is |
| `list_photos`    | lists what is on the floor                     |

### Scripts and folders

After `setup`, `rain` below stands for `node ~/.raining-photos/app/dist/rain.js`.

```sh
rain drop sound.wav "Glass" --agent Otis
rain drop chart.png "Sales by month" --agent Otis --job "Sales report"
rain status "Drawing the map" --agent Atlas --progress 40
rain watch ~/Pictures/Agents
```

New pictures and sounds in a watched folder fall, the ones that are already there do not. You
can also choose the folder on the page, in **Settings** under the list of agents.
Better take a folder of its own than all of Downloads: private pictures would fall
too.

A picture carries the agent's name if a log shows which agent saved it, otherwise
the name of the folder. Every folder inside is one agent. A `.txt` file of the
same name gives the line, and an `agent.json` may give a `name`, `job`, `message`,
`progress` and `state`.

```sh
curl http://localhost:7246/api/photos -H "content-type: application/json" \
  -d '{"agent":"Pico","message":"First light","image_path":"/tmp/scene.png"}'
```

For audio, use `audio_path` or `audio_base64` with the same request or with
`share_progress`. A title in the file takes precedence over the message.

## Privacy

- The page only answers to your own computer. Other websites cannot read it or
  write to it.
- Nothing is sent anywhere. There is no account and no tracking.
- Agent logs are read, never changed. The list needs their titles, steps and
  pictures. Turn that off with `rain agents off`, or only the pictures with
  `rain pictures off`.
- Photos and tapes are copied to `~/.raining-photos`. The latest 1000 are kept.
- Before you record or share your screen, press **H** on the floor. Tapes and the Player stay hidden too. Names, words and pictures
  are gone from the whole page, and only the number of photos is left. Turn it off
  in **Settings** under the list of agents.

## Remove

```sh
node ~/.raining-photos/app/dist/rain.js remove
```

This disconnects your agents and deletes the program. OpenCode has no command for
that, so take the server out of its settings yourself. Your photos stay in
`~/.raining-photos` until you delete that folder.

## How it works

A small Node server keeps the photos and tells the page about new ones as they
come. The page is [three.js](https://threejs.org), with
[Rapier](https://rapier.rs) for the physics: each photo is a thin sheet with air
under it, which is why it sails and flutters. When everything lies still, nothing
is drawn, so an open page costs almost nothing.

| Where             | What                            |
| ----------------- | ------------------------------- |
| `server/logs.ts`  | reads the log of each program   |
| `server/found.ts` | finds the logs and follows them |
| `server/tools.ts` | the MCP tools                   |
| `src/fall.ts`     | falling, tossing and tidying    |
| `src/agents.ts`   | the list of agents              |
| `server/asks.ts`  | who waits for permission        |
| `server/t3.ts`    | the threads in T3 Code          |
| `src/albums.ts`   | the shelf and the albums        |
| `src/party.ts`    | snow and fireworks              |
| `src/snow.ts`     | draws the snow all at once      |
| `src/player.ts`   | the player on the page          |
| `src/machine/`    | the player itself               |
| `models/`         | draws its parts with Blender    |

The player is one simulation with 2000 steps a second. Pictures and sound only
read it. `machine.ts`, `drive.ts` and `reels.ts` are the works, `stage.ts` draws
them, `reader.ts` is the tape head. All sizes are in millimetres in
`sizes.json`, for the simulation, the models and the tests alike.

To add another program, write one reader in `server/logs.ts`, add its folder in
`server/found.ts`, and add a test in `server/found.test.ts`.

## Work on it

Needs Node 22.18 or newer.

```sh
npm install
npm run build
npm start
```

`npm run dev` shows changes to the page as you make them. Run `npm test` and
`npm run check` before you send a change, and `npm run build` last: `dist` is part
of the repository, so that the commands above work without building.

The parts of the player are in `public/player`. To change them you need
[Blender](https://www.blender.org) 5.3:

```sh
node models/prints.mjs                  # what is printed on it
blender -b -P models/textures.py        # fine surfaces
blender -b -P models/export.py          # all parts
blender -b -P models/shoot.py -- front target.png   # a picture to compare with
blender -b -P models/rack.py -- raw boards   # the oak rack
blender -b -P models/rack.py -- raw cases    # its clear cases
node models/rack.mjs raw                     # makes the page's pictures of them
```

MIT licence. [Credits](CREDITS.md)
