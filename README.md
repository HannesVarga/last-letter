# Last Letter

A word chain game for two to four players. Name something from the category, and your answer has to start with the last letter of the one before:

> Andrea Pirl**o** → **O**mar Reki**k** → **K**ant**é** → **E**rling Haalan**d** → **D**avid Beckham

Play online with a room code, or pass one device back and forth. There are no accounts, no points and no rounds. The game ends when someone gives up or runs out of time.

**Categories:** footballers, actors, movies & series, countries, capital cities, songs, music artists.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer (24 recommended) and [Git](https://git-scm.com). After installing Node.js, open a new terminal. Then:

```sh
git clone https://github.com/HannesVarga/last-letter.git
cd last-letter
npm install
npm run build
npm start
```

Open <http://localhost:3000>. Press Ctrl+C in the terminal to stop the game, and run `npm start` in the same folder to play again. If PowerShell says that running scripts is disabled, type `npm.cmd` instead of `npm`.

To play online with someone on the same Wi-Fi, they open your computer's address on port 3000.

For development, `npm run dev` starts the server and a hot-reloading client on <http://localhost:5173>.

| Command | What it does |
|---|---|
| `npm test` | Rules, data and real multiplayer socket tests |
| `npm run typecheck` | TypeScript check |
| `npm run data` | Rebuilds the answer database (see below) |

## Put it online

The repository has a `Dockerfile` that runs anywhere containers do, and a `render.yaml` for [Render](https://render.com): choose **New → Blueprint** and pick this repository.

Things to know:

- **Run one instance.** Rooms live in the server's memory, so a second instance would not see them, and a restart ends running games.
- **Give it 512 MB of memory.** With all seven categories loaded it uses about 250 MB. A tenth of a processor core is enough, because `npm run build` compresses and indexes the answers ahead of time.
- **Free hosting sleeps.** Render's free plan stops the server after 15 minutes without visitors, and the next visit takes about a minute. It can also restart at any time.

Settings are optional and listed in [.env.example](.env.example). The useful one is `TMDB_TOKEN`, a free key that gives better movie posters. It stays on the server.

## Rules worth knowing

- Capitals, accents, spaces and punctuation don't matter: `ngolo kante` becomes N'Golo Kanté. Digits don't count as letters, so CR7 ends on R.
- One person is one answer. After Zlatan, Ibrahimović is taken. A title is also one answer in every language, and Home Alone blocks its numbered sequels.
- Three wrong guesses in a turn start a 10-second timer. More guesses never reset it. It pauses only while the others review an answer.
- Giving up or running out of time knocks you out. The next player gets the same letter, and the last one standing wins.
- If the database doesn't know an answer, the player backs it up with a fact and the opponent decides. With three or four players, at least half of the others have to accept. One single-letter typo per player per game can be corrected the same way.
- Each player can skip one turn and swap one letter.
- Music artists need 50,000 monthly listeners on Spotify. Artists outside our ranking go to the other players, with a link to check.
- If no answers are left on a letter, or nobody can answer it, the game picks a new one. Online, a review that is ignored for a minute counts as accepted, so nobody can stall.

### Settings

These are the classic rules. Before a game, whoever sets it up can change them (online, the host):

| Setting | Choices |
| --- | --- |
| Time per answer | off, 10, 15, 20, 30, 45 or 60 seconds. The clock waits up to 30 seconds while you write a proof |
| Lives | 1, 2, 3 or 5. Running out of time or giving up costs one |
| Skips and random letters | none, 1, 2 or 3 of each per player |
| Unknown answers | the others vote, or they don't count |
| Chaos wheel | off, or a spin every round, every 2 or every 3 rounds |

### Chaos wheel

The wheel spins at the start and then again and again. Each spin brings a special rule, and you can take modes off the wheel.

| Mode | What it does |
| --- | --- |
| Hot potato | A hidden bomb ticks. Whoever has the turn when it goes off loses a life |
| Rewind | Answers end with the letter, and their first letter is next |
| Go long / Keep it short | Only long, or only short, answers count |
| Forbidden letter | One letter may not appear anywhere in an answer |
| Lights out | The last answer and its letter vanish after a few seconds |
| Rush hour | The clock is cut in half, or set to 10 seconds |
| Double trouble | Every turn takes two answers |
| Detour | The category switches to countries or capital cities |
| Almost last | The second-to-last letter is next |
| Lucky dip | A random letter of the answer is next |
| Who's next? | A random player goes next (three or four players) |
| Jackpot | Everyone gets an extra skip and random letter |

## How it works

```
shared/    Rules engine, text matching and answer lookup. Runs on both sides.
server/    Express and Socket.IO: rooms, packs, artwork lookup, rate limits
client/    React interface, sounds (synthesised, no audio files), offline support
scripts/   Database builder
data/      packs/ is generated, curated/ is edited by hand
tests/
```

The rules live in one class, `Game` in [shared/engine.ts](shared/engine.ts). Online, the server owns it: browsers send actions such as "submit this text" and get back what they are allowed to see. The countdown is a deadline on the server's clock. In same-screen mode the same class runs in the browser, so it works offline once a category has been downloaded.

Finished games are stored in the browser for seven days and never sent anywhere.

## Answer database

About 1.1 million answers, built by `npm run data` into `data/packs/`:

| Source | Used for | Terms |
|---|---|---|
| [Wikidata](https://www.wikidata.org), queried through [QLever](https://qlever.dev) | Names, aliases, translations, years, credits | CC0 |
| [MusicBrainz](https://musicbrainz.org), also through QLever | Album tracks by about 22,000 artists | CC0 |
| [kworb.net](https://kworb.net/spotify/listeners.html) | Spotify monthly listeners for about 25,000 artists, down to roughly 500,000 listeners | Its FAQ invites reuse of the data |
| [flag-icons](https://github.com/lipis/flag-icons) | Flags | MIT ([licence](client/public/flags/LICENSE.txt)) |

Downloads are cached in `.cache/`. Add `-- --fresh` for new data, or name a category to rebuild only that one: `npm run data -- songs`. QLever allows a limited amount of query time per hour. The builder waits out short pauses. If it has to give up, run the same command again later and it continues where it stopped.

Songs that MusicBrainz lists are left out when a lesser-known artist released them only once. The limits are in `scripts/build-data.ts`.

To add a nickname or fix a country name, edit the files in `data/curated/` and rebuild.

Pictures are not stored. The server looks up an address the first time an answer is played and remembers it, trying Wikimedia Commons, TMDB, TVmaze, Deezer, Apple Music and Wikipedia depending on the category. If there is no picture, the game draws a card.

**Before you run this commercially:** movie posters and cover art belong to their owners. Without a TMDB key, film posters come from Wikipedia, where they are used under fair use. Set `WIKIPEDIA_POSTERS=off` to leave them out. Deezer, Apple and TMDB have their own terms for commercial use.

This product uses the TMDB API but is not endorsed or certified by TMDB.
