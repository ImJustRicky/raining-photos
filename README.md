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

Only want to see it first? This drops ten made-up photos and connects nothing:

```sh
npx -y github:ImJustRicky/raining-photos demo
```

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
| Add your own            | drop a picture on the page, or paste    |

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
| `share_progress` | drops a picture, a line, or both               |
| `report_status`  | says what the agent does now and how far it is |
| `list_photos`    | lists what is on the floor                     |

### Scripts and folders

After `setup`, `rain` below stands for `node ~/.raining-photos/app/dist/rain.js`.

```sh
rain drop chart.png "Sales by month" --agent Otis --job "Sales report"
rain status "Drawing the map" --agent Atlas --progress 40
rain watch ~/Pictures/Agents
```

New pictures in a watched folder fall, the ones that are already there do not. You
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

## Privacy

- The page only answers to your own computer. Other websites cannot read it or
  write to it.
- Nothing is sent anywhere. There is no account and no tracking.
- Agent logs are read, never changed. The list needs their titles, steps and
  pictures. Turn that off with `rain agents off`, or only the pictures with
  `rain pictures off`.
- Photos are copied to `~/.raining-photos`. The latest 1000 are kept.
- Before you record or share your screen, press **H**. Names, words and pictures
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

MIT licence. [Credits](CREDITS.md)
