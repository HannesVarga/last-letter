# Last Letter

A word chain game for one to four players. Name something from the category, and your answer has to start with the last letter of the one before:

> Andrea Pirl**o** → **O**mar Reki**k** → **K**ant**é** → **E**rling Haalan**d** → **D**avid Beckham

- **Online:** up to three others join with a five-character code, a link or a QR code.
- **Same screen:** pass one device around.
- **Solo:** take on the computer at three levels, or the clock.
- **Daily challenge:** one category and one first letter for everyone, once a day, with scores to beat and a result to share.

A game ends as a poster: the whole chain, every answer in the colour of whoever said it, ready to save or send.

Trophies reward things such as beating the best computer, long chains and answers for every letter. They stay on the device.

There are no accounts and no rounds. A game ends when someone has no answer and someone else does. In Team up, you all play for the longest chain instead.

**Categories:** footballers, actors, movies & series, music artists, video games, brands & companies, animals, countries, capital cities, cities.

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
- **Give it 512 MB of memory.** With all ten categories loaded it uses about 180 MB, and with 150 busy rooms at once it stayed under 300 MB. A tenth of a processor core is enough, because `npm run build` compresses and indexes the answers ahead of time.
- **Free hosting sleeps.** Render's free plan stops the server after 15 minutes without visitors, and the next visit takes about a minute. It can also restart at any time.

Settings are optional and listed in [.env.example](.env.example). The useful one is `TMDB_TOKEN`, a free key that gives better movie posters. It stays on the server.

## Rules worth knowing

- Capitals, accents, spaces and punctuation don't matter: `ngolo kante` becomes N'Golo Kanté. Digits don't count as letters, so CR7 ends on R.
- The first letter is already on the screen. Type the whole answer, or just go on from there: after K, `anté` is Kanté.
- One wrong letter in an answer of seven letters or more is forgiven when it is clear what was meant: `Critiano Ronaldo` counts. Shorter answers only get that for well-known names.
- A surname is enough for well-known footballers and actors: `Clooney` is George Clooney.
- One person is one answer. After Zlatan, Ibrahimović is taken. A title is also one answer in every language, and Home Alone blocks its numbered sequels. Video games work the same way.
- The first letter is drawn from those with plenty of well-known answers.
- Giving up or running out of time knocks you out, and the next player gets the same letter. The last one standing wins, but has to back it up by answering that letter too. If nobody can, nobody is out.
- When a letter beats everyone, or has no answers left, the game takes another letter from the last answer: after Germany, the Y could become an R.
- Three wrong guesses in a turn start a 10-second timer. More guesses never reset it. It pauses only while the others review an answer.
- When a clock runs out, whatever has been typed is sent. Around one device, the clock waits two seconds while it changes hands.
- If the database doesn't know an answer, the player proves it with a fact and the opponent decides. With three or four players, at least half of the others have to accept. A declined answer can't be sent again. The computer takes your word for it.
- Each player can skip one turn and swap one letter.
- Music artists need 50,000 monthly listeners on Spotify. Artists outside our ranking go to the other players, with a link to check.
- Online, nobody can stall: a review that is ignored for a minute counts as accepted, and a turn without a time limit ends after two minutes.
- Answers that hardly anyone would think of are marked as deep cuts.

### Team up, against the clock and the daily challenge

- Everyone shares one clock that starts at 60 seconds. Nobody is knocked out: when it runs out, the length of the chain is the result.
- An answer adds 6 seconds at first, one less after every ten answers, and never less than 2. A deep cut adds 3 more.
- A new letter costs 10 seconds. Only answers the database knows count.
- The daily challenge is worked out from the date, so everyone gets the same one without a server keeping it. It changes at midnight local time. The scores to beat come from the three computer players, playing the same challenge. There is one try a day, and results and streaks stay on the device.

### Challenge links

After a game against the clock you can send a friend a link. It holds the category, the dice, your score and your name, so nothing is stored on the server. Anyone can edit a link, so the score is a matter of honour.

### Settings

These are the classic rules. Before a game, whoever sets it up (online, the host) can pick a preset, Classic, Party, Blitz, Full chaos, Medley or Team up, or change the details:

| Setting | Choices |
| --- | --- |
| Match | one game, or first to 2, 3 or 5 wins |
| Time per answer | off, 10, 15, 20, 30, 45 or 60 seconds. The clock waits up to 30 seconds while you write a proof |
| Clock | steady, or getting faster: a tenth less after every five answers, down to 5 seconds |
| Lives | 1, 2, 3 or 5. Running out of time or giving up costs one |
| Skips and random letters | none, 1, 2 or 3 of each per player |
| Unknown answers | the others vote, or they don't count |
| Chaos wheel | off, or a spin every round, every 2 or every 3 rounds |

### Medley

The category changes every round, between the one you picked and countries, capital cities, animals, cities, brands and video games. The letter carries over. You can choose which categories are in it, as long as there are two.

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
| Detour | The category switches to countries, capital cities or animals |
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

The rules live in one class, `Game` in [shared/engine.ts](shared/engine.ts). Online, the server owns it: browsers send actions such as "submit this text" and get back what they are allowed to see. The countdown is a deadline on the server's clock. In same-screen and solo mode the same class runs in the browser, so they work offline once a category has been downloaded. The computer opponent in [shared/bot.ts](shared/bot.ts) plays through the same actions as everyone else: it knows a share of the best-known answers, and better levels know more and think faster.

Finished games are stored in the browser for seven days and never sent anywhere.

## Answer database

About 530,000 answers, built by `npm run data` into `data/packs/`:

| Source | Used for | Terms |
|---|---|---|
| [Wikidata](https://www.wikidata.org), queried through [QLever](https://qlever.dev) | Names, aliases, translations, years, credits | CC0 |
| [kworb.net](https://kworb.net/spotify/listeners.html) | Spotify monthly listeners for about 25,000 artists, down to roughly 500,000 listeners | Its FAQ invites reuse of the data |
| [flag-icons](https://github.com/lipis/flag-icons) | Flags | MIT ([licence](client/public/flags/LICENSE.txt)) |

Downloads are cached in `.cache/`. Add `-- --fresh` for new data, or name a category to rebuild only that one: `npm run data -- actors`. QLever allows a limited amount of query time per hour. The builder waits out short pauses. If it has to give up, run the same command again later and it continues where it stopped.

To add a nickname, rename an answer or leave one out, edit the files in `data/curated/` and rebuild. `extra.json` there holds nicknames, entries that Wikidata files under something odd, and the right names for entries that somebody renamed there as a joke. It needs no download: run `node scripts/touch-up.ts`, then `npm run build`. `tests/obvious.ts` lists the answers people think of first, and the tests fail if a new category misses one. Names that are listed in a category but famous for something else are in [shared/misfits.ts](shared/misfits.ts). They still count, but the computer and the "could have said" suggestions skip them.

Pictures are not stored. The server looks up an address the first time an answer is played and remembers it, trying Wikimedia Commons, TMDB, TVmaze, Deezer and Wikipedia depending on the category. If there is no picture, the game draws a card.

**Before you run this commercially:** movie posters and artist pictures belong to their owners. Without a TMDB key, film posters come from Wikipedia, where they are used under fair use. Set `WIKIPEDIA_POSTERS=off` to leave them out. Deezer and TMDB have their own terms for commercial use.

This product uses the TMDB API but is not endorsed or certified by TMDB.
