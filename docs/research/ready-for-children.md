# Ready for other children (J4) and getting online

Research, looked up January 1, 2027. Nothing was installed, run or measured. This is not legal advice.

## 1. In short

- **Hosting:** one container on one small always-on server with a lasting disk. Fly.io (about $7/month) is the simplest fit. A tunnel to a home computer is a good free first step. The user chooses.
- **Backups:** copy the server's own backup files off the machine with a mirroring sync. **Litestream as the code stands can't read the database** (exclusive lock).
- **Law:** keep it private, invite-only, non-commercial, with nickname only. Write parents a one-page notice and get a yes before a link is made.
- **Devices:** iPad stays "unverified" until a real one is tried. Borrow one, or pay for a month of a real-device cloud (which doesn't show heat or long play).
- **Two hours:** a scripted route, frame-time percentiles, and resource counts that must level off.
- **Sound:** synthesize voices and weather with Web Audio. CC0 files for water and steps.
- **Children:** pairs or one at a time, 30 to 45 minutes, watch more than ask. Security: tests in the repository plus one scan of the hosted game.

## 2. What is there now

- `server/main.ts`: `overHttps: false` is written in. Listens on 127.0.0.1, or a home address with `TERRAIN_HOME_NETWORK=yes`. Saves on SIGINT/SIGTERM. Reads `PORT`, `TERRAIN_DATA`, `TERRAIN_TUNING`.
- `server/our-name.ts`: only `localhost`, `127.0.0.1` and the home address are accepted as `Host`. A hosted name is refused today.
- `server/gate.ts`: with `overHttps` it already uses a `__Host-` cookie with `Secure`, and expects an `https` origin. `server/sign-in.ts` signs out http devices after the move.
- `client/net/connection.ts` turns `https` into `wss` by itself. `server/sockets.ts` checks origin and device on upgrade and caps message size. I saw no limit on how many messages a second.
- `server/app.ts`, `server/pages.ts`: CSP and other headers, no HSTS. `server/connections.ts` and `wrong-links.ts` count by `remoteAddress`, so behind a proxy everyone shares one limit (the plan says to recheck).
- `server/administrator.ts`: own port, answers only when `Host` is `127.0.0.1:<port>`. `server/commands.ts`: a socket file in the data folder.
- `server/database.ts`: `locking_mode = EXCLUSIVE`, WAL. `server/backups.ts`: whole copies by `VACUUM INTO` in `data/backups`, hourly, 24 latest plus 30 days (tuning). Deleting a player rewrites every backup.
- `data/sign-in.db` holds devices, pauses and **the list of deleted players**, and is not backed up.
- `client/view/frames.ts`, `frame-rate-panel.ts`: fps and slowest frame each second (`?fps`). `client/view/view.ts`: WebGPU with a 3 s fallback to WebGL2, pixel ratio capped at 2 (High) and 1.5 (Low), device-lost handled.
- No Dockerfile, no sound code, no web app manifest. `.github/workflows/checks.yml` checks pull requests; nothing deploys.

## 3.1 Hosting

| Option | Price seen (January 1, 2027) | Notes |
|---|---|---|
| Fly.io, shared-cpu-1x | 512 MB $3.69, 1 GB $6.70 in the cheapest US region, more elsewhere; volume $0.15/GB; snapshots $0.08/GB after 10 GB free; own IPv4 $2; egress $0.02/GB in US/Europe ([pricing](https://docs.fly.io/about/pricing)) | Runs a container, gives https. One machine plus one volume matches "only one runs". |
| Render, smallest paid | $7 for 512 MB, disk $0.25/GB, 5 GB traffic then $0.15/GB ([pricing](https://render.com/pricing)) | Simple. The traffic allowance is the thing to watch: the server sends state 30 times a second. |
| Hetzner small VPS | About €5.50 to €6.50 with IPv4 after a June 2026 rise ([search: price adjustment](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/); page not opened). One report says these plans could not be ordered for a while ([bitdoze](https://www.bitdoze.com/hetzner-cloud-cost-optimized-plans/)) | Most room for the money. You patch the machine and set up https yourself. |
| Home computer + [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel) | No server fee | https on ports 443, 8443, 10000; unpublished bandwidth limits; needs your tailnet's domain name. Public to the internet. |
| Home computer + [Cloudflare Tunnel](https://developers.cloudflare.com/network/websockets/) | Free plan carries WebSockets; needs a domain | Connections drop when Cloudflare restarts. Its quick tunnels are for testing only. Cloudflare ends TLS, so it sees the traffic. |

Fits: Fly.io, one machine, in a region near the players. Doesn't fit: anything that scales to zero or runs two copies, or serverless sockets.
A tunnel is cheapest and keeps data at home, but the game is only up while the computer is awake, and a flaw exposes a family computer.

Before any host, one code change set (my inference from the files above):
1. A setting for the public name and https: `our-name.ts`, `overHttps: true`, listen on `0.0.0.0` only then, add HSTS. Test: a foreign `Host` or `Origin` is refused; the cookie is `__Host-` and `Secure`.
2. Behind a proxy, take the client address from the one header that proxy sets, only when configured. Test: one stranger's wrong links don't block another; a forged header with no proxy changes nothing. Note `connections.ts` counts at connect time, before any header exists, so its per-address cap must be raised or rethought.
3. A Dockerfile (Node 24.24.0 as in `package.json`, `pnpm build`, `node server/main.ts`, data on the volume). Add CI that builds it and loads the sign-in page. Limit: one instance.
4. The administrator page: never publish its port. Run `node server/admin.ts` or `invite.ts` inside the container, and forward the port to the **same number** on the user's Mac so the `Host` check passes. Check early whether the host's forwarding reaches a loopback listener; I did not confirm that Fly's does. An SSH tunnel on a VPS does.

Also count the traffic: log bytes sent per player per minute in a local run before choosing a plan with an allowance.
Main risk: a proxy delaying or dropping sockets. Cheapest test: deploy an empty world with one test player for a day.

## 3.2 Backups off the machine

- [Litestream](https://litestream.io/tips/) streams WAL changes to object storage about every second. But it is a second process that reads the database, and SQLite says others get `SQLITE_BUSY` while one holds [exclusive locking mode in WAL](https://sqlite.org/wal.html). Using it means dropping the lock that stops two servers from overwriting each other. It also [keeps old data for its retention time](https://litestream.io/reference/config/) (24 h by default), so a deleted child stays there that long, and 0.5 has [no client-side encryption](https://litestream.io/reference/config/).
- **Fits better (my inference):** after each backup, and after each deletion, mirror `data/backups` to a private bucket or a second machine: upload new and changed files, remove files that are gone. Deletion then reaches the copies, because `backups.ts` rewrites them. Turn **object versioning off**, or erased data survives. Loses at most an hour (lower `backUpEveryMinutes` to 5 to 15 if that matters).
- Restoring on a new machine: without `sign-in.db`, everyone needs new links, pauses are forgotten, and **the deleted-player list is gone**, so an old copy could bring a child back. Mirror the deleted-player ids too (ids only), and apply them on restore.
- Order: (1) a restore command that applies the deleted list, tested; (2) the mirror, tested against a fake store: delete a player, the copy no longer holds them; a failed upload is reported and tried again; (3) a written restore drill, done once for real.
- Host disk snapshots also keep erased data for their retention. Say so in the parents' notice, or turn them off once the mirror works.

## 3.3 Children's privacy law

Not legal advice. Which law applies depends on where the players and the operator are.

- **COPPA (US).** The FTC says it applies to [commercial sites, not most nonprofits](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions). A family game with no money, ads or business is most likely outside it (inference). If it did apply: a [nickname that can't be used to contact someone is not listed as personal information, and device identifiers used only to run the service need no consent](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions); [persistent identifiers and biometric identifiers are in the definition](https://www.law.cornell.edu/cfr/text/16/312.2). The [2025 amendments](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule) had to be followed by April 22, 2026 and changed security and retention duties (rule text of those not read).
- **GDPR (EU, UK).** It does [not apply to a purely personal or household activity](https://gdpr-info.eu/art-2-gdpr/). Friends' children from other homes may stretch that: unsure. [Article 8](https://gdpr-info.eu/art-8-gdpr/): where consent is the basis, under 16 (countries may lower it to 13) needs a parent's consent.
- **UK children's code.** Covers online services children are likely to use that are "normally provided for payment". Free and not-for-profit ones [can count](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/the-children-s-code-and-education-technologies-edtech/) if that kind of service is usually commercial; see the [scope page](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/services-covered-by-this-code/) (search results only). The design already does most of what it asks in spirit (little data, no profiling, no nudges).

Practical, whatever applies: a short notice a parent can read (what is stored: nickname, creature, place, device label the adult typed, last use; where; how long backups and logs last; how to delete; who to ask); the parent says yes before the link; the adult never types a real name in a device label; check what the host and tunnel log (IP addresses) and for how long.
The parent running it should check: their country's rule, whether any money or organization is involved (that changes the answer), and the host's data terms. Jev (1B) needs its own check.
Order: the notice page reachable from the sign-in page; then an end date for unused players if wanted. Test: deleting removes every row and backup trace (already covered in `server/deletion.test.ts`; extend to the mirror).
Risk: the circle of players grows past friends. Early check: the user names who will play before hosting.

## 3.4 Devices

- WebGPU ships in [Safari 26 on macOS, iOS and iPadOS](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/). A four-year-old iPad on an older system gets WebGL2: test both (`?webgl`).
- WebKit can kill a page or GPU process for memory; reports exist ([Apple forum](https://developer.apple.com/forums/thread/822200), [WebKit bugs](https://bugs.webkit.org/show_bug.cgi?id=253172), search results only). I found no official limit.
- Sound [starts only after a tap or key](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay). iOS moves a context to [`interrupted`](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state) on leaving the page; resume it. The silent switch mutes Web Audio unless [`navigator.audioSession.type`](https://developer.mozilla.org/docs/Web/API/AudioSession/type) is `"playback"` (search results). Recommend leaving it: silent should mean silent.
- Android: [remote debugging from the Mac](https://developer.chrome.com/docs/devtools/remote-debugging) with the Pixel. One Pixel 6 says little about cheaper phones. Firefox and Edge: one pass each by hand, plus Playwright WebKit and Firefox projects for loading and sign-in (not looks or speed).
- Without an iPad: Mac Safari, then the [Xcode simulator](https://developer.apple.com/documentation/safari-developer-tools/installing-xcode-and-simulators) for layout, safe areas and Web Inspector. A real-device cloud ([BrowserStack](https://www.browserstack.com/pricing), from $39/month billed yearly for the plan that names iOS devices) checks loading, touch and crashes. None of these tell you speed after heating, memory deaths over two hours, the silent switch, or how a child's fingers reach. Borrow one.
- Order: a manifest and touch fixes found on the Pixel; audio unlock; a written device checklist (sign in, build, walk with thumb plus look finger, rotate, switch apps, lock 5 minutes, two-finger pinch, edge swipe).
- Risk: iPad memory. Early test: borrow one now for 30 minutes on High and Low, not at J4.

## 3.5 Speed and memory over two hours

- Record per run: median, 95th and 99th percentile and worst frame time; frames over 33 ms (Pixel) or 17 ms (Mac); draw calls and triangles (`renderer.info.render`); first and last 10 minutes apart, to catch heating. The current per-second reading can't give percentiles: keep a histogram in `client/view/frames.ts` (pure, unit-tested) and print it with `?fps`.
- GPU time: in three 0.188, `trackTimestamp` is removed. Use `GPUTimer` (`begin`, `render`, `await end()`); it needs a timestamp extension and returns null without one (read in the installed source, `three/src/renderers/common/GPUTimer.js`).
- Leaks: log once a minute `renderer.info.memory` (geometries, textures, programs, uniform buffers, render targets, total bytes: present in 0.188's `Info.js`) and the JS heap. [Dispose geometries, materials and textures yourself; some counts stay because of caching](https://threejs.org/manual/en/how-to-dispose-of-objects) (search result). The test is "levels off", not "returns to zero". For the heap use [Chrome's memory tools](https://developer.chrome.com/docs/devtools/memory-problems). Server: log `process.memoryUsage()` and tick time.
- Repeatable test: a script that plays the built game with a fixed route and sky time (`?sky=`), 11 scripted players (different bodies: none, two, eight legs), animals on; on the Mac with a real GPU, not headless without one; on the Pixel over remote debugging, unplugged, same brightness, started cool. Run 10 minutes often, 2 hours before J4.
- Churn is what leaks: friends join and leave every few minutes, a creature is redesigned, plants are eaten and regrow, the phone sleeps and wakes.
- Order: histogram; counters log; route script; fix what it shows. Risk: heat on the Pixel. Early test: 20 minutes now.

## 3.6 Sound

- Voices: synthesize. A source (a pulse or noise) through a few band-pass filters (formants). Longer vocal tracts give [closer-spaced formants, which track body size in monkeys](https://scilit.com/publications/104e12284a20bdec0e0ed9edd7834cf6) (Fitch 1997, search result). So: throat length sets formant spacing, size sets pitch, lungs set length and loudness. Keep the mapping a pure function in `shared`, numbers in tuning; test that a bigger body sounds lower, and every allowed body stays in an audible range.
- Water, wind, rain: looped noise with filters. Steps: a few short CC0 samples per ground, pitched by weight. [Freesound](https://freesound.org/help/faq/) has CC0, CC-BY and CC-BY-NC: take CC0 only, list each in a `CREDITS.md`. No NC in an MIT repository.
- One `AudioContext`, made on the first tap; gain buses for voices, world and music if any; [volume and mute controls](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices), saved. Cap voices (for example the 6 nearest) and disconnect finished nodes; measure on the Pixel.
- Captions and no sound-only information ([guidelines](https://gameaccessibilityguidelines.com/basic/)): a small icon with a word and direction ("call ←").
- Order: unlock plus volume panel; own call; others' calls with distance; steps; water and weather; captions. Test unlock, resume after switching apps, saved volume. Ears judge the rest.
- Risk: voices sound like a synthesizer or are unpleasant. Early test: a one-page demo with five bodies for the user to hear.

## 3.7 Reading level, icons, access

- WCAG's [reading level](https://www.w3.org/WAI/WCAG22/Understanding/reading-level.html) advice (lower secondary) is too hard for a 7-year-old. Aim lower (my inference): sentences of about 8 words, everyday words, picture plus word on every control, spoken help later if needed.
- Take as the checklist the [basic game accessibility guidelines](https://gameaccessibilityguidelines.com/basic/) and from [WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/): contrast 4.5:1 text and 3:1 controls, never color alone, large spaced touch targets, reduced motion, text sizes, separate volumes, text that waits.
- Order: put all on-screen words in one file per page; a test that lists words and fails on the banned word and long sentences; contrast and target-size checks in a browser test; `prefers-reduced-motion`; keyboard reach through the builder.
- Risk: the builder needs reading. Early test: watch one 7-year-old build (also the design's "without adult help").

## 3.8 Security test

- Follow the [OWASP WebSocket list](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html): origin on upgrade, auth, session end, size, rate, `wss`, no tokens in logs.
- Most is tested already (`server/gate.test.ts`, `sockets.test.ts`, `sign-in.test.ts`). Add: a flood of valid messages from a signed-in device doesn't slow the tick (limit it if it does); a removed device's socket closes; the hosted address refuses plain http; confirm in the host's logs that no link secret appears (it is in the address fragment and the body today, which is right); no admin port is reachable from outside; `pnpm audit:all` clean; container doesn't run as root.
- Once, against the hosted copy with test players: a port scan and an OWASP ZAP baseline scan by the user or a helper. Device links: once-only, 10 minutes, 90-day device life are set. Tell parents a shared tablet shares the player.

## 3.9 Play-testing with 7 to 13 year olds

- From [NN/g](https://www.nngroup.com/articles/usability-testing-minors/): signed parental consent; pairs help ages 6 to 8, older children manage alone; ask them to teach you; generic praise; a parent out of the child's sight and quiet. NN/g used up to 60 minutes; 30 to 45 is my choice for a game. Children also say yes themselves and may stop.
- The [Fun Toolkit](https://experience.aalto.fi/fun-toolkit/) (smiley scale, again-again table) was made for ages 5 to 10. Younger children give high marks readily, so prefer what they do (my inference).
- With few children: 3 to 5, mixed ages, two rounds with fixes between. Same tasks: sign in, make a creature, find water, eat, find your friend. Note where they stop, ask for help, or laugh. Afterwards: "What would you change?" and "Would you play again?". No video or audio; notes with invented names; nothing identifying in the repository.
- Also watch for: frustration at death, anything frightening at night, anything a child reads as suggestive.

## 3.10 The two unsteady browser tests

`docs/next/reviewer.md` already has both causes' briefs. What Playwright's docs advise:
- Use [retrying assertions and `expect.poll`/`toPass`](https://playwright.dev/docs/test-assertions) (note `toPass` has no timeout by default), and [web-first assertions](https://playwright.dev/docs/best-practices) rather than one-off reads.
- [`routeWebSocket`](https://playwright.dev/docs/api/class-websocketroute): `onMessage` stops automatic forwarding and `onClose` stops automatic closing, so the test must forward both. `together.spec.ts` does.
- My inference: drive the fake network by events (the first answer was dropped, the page closed that socket), not by elapsed time; and read positions in the page at one moment, or wait on a condition that stays true, instead of comparing two samples apart. `waitForTimeout` followed by a single look, as in the crash test, is the fragile shape.

## Order of small pull requests

1. Public name and https setting. 2. Proxy address handling. 3. Container. 4. Restore command and deleted list. 5. Off-machine mirror. 6. Parents' notice. 7. Frame histogram and counters. 8. Route script. 9. Sound, in the steps above. 10. Words, access checks. 11. Message limit and security tests. 12. Device checklist and iPad pass.
Also before J4, from the plan: leg bumping, the slow phone's old page, and clouds (plan sections A1, B2 and after J2).

## 4. Decisions for the user

1. **Where it runs.** Recommend: tunnel for the first trial with one known family, then Fly.io near the players. About $7 to $10 a month plus a domain if wanted.
2. **Who may play.** Recommend: only children of families you know, one written yes each, no money of any kind.
3. **Off-machine copies.** Recommend: mirror the hourly backups to private storage with versioning off. Accept up to an hour lost.
4. **iPad.** Recommend: borrow one early; else a month of a device cloud and say "unverified for long play".
5. **Silent switch.** Recommend: silent means silent.
6. **Music.** Recommend: none for 1A.

## 5. Sources

Opened:
- [Fly.io pricing](https://docs.fly.io/about/pricing): machine, volume, traffic prices. [Render pricing](https://render.com/pricing): smallest service and disk.
- [Hetzner backups doc](https://docs.hetzner.com/cloud/servers/backups-snapshots/overview/) and [cloud page](https://www.hetzner.com/cloud/): only starting prices; no backup price confirmed.
- [Cloudflare WebSockets](https://developers.cloudflare.com/network/websockets/): free plan, restarts.
- [Litestream tips](https://litestream.io/tips/), [config](https://litestream.io/reference/config/): timing, retention, encryption. [SQLite WAL](https://sqlite.org/wal.html): exclusive mode.
- [FTC COPPA FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions): nonprofits, identifiers. [16 CFR 312.2](https://www.law.cornell.edu/cfr/text/16/312.2): definitions. [2025 final rule](https://www.govinfo.gov/content/pkg/FR-2025-04-22/html/2025-05904.htm): only its preamble read.
- [GDPR art. 2](https://gdpr-info.eu/art-2-gdpr/), [art. 8](https://gdpr-info.eu/art-8-gdpr/): household exemption, child consent.
- [Safari 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/): WebGPU. [MDN autoplay](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay), [context state](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state), [Web Audio practice](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices).
- [Chrome remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging), [memory problems](https://developer.chrome.com/docs/devtools/memory-problems). [Xcode simulators](https://developer.apple.com/documentation/safari-developer-tools/installing-xcode-and-simulators): page was thin. [BrowserStack pricing](https://www.browserstack.com/pricing).
- [Freesound FAQ](https://freesound.org/help/faq/): licenses.
- [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [reading level](https://www.w3.org/WAI/WCAG22/Understanding/reading-level.html), [game guidelines](https://gameaccessibilityguidelines.com/basic/).
- [OWASP WebSocket](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html): checklist. [NN/g minors](https://www.nngroup.com/articles/usability-testing-minors/), [Fun Toolkit](https://experience.aalto.fi/fun-toolkit/).
- [Playwright assertions](https://playwright.dev/docs/test-assertions), [best practices](https://playwright.dev/docs/best-practices), [WebSocketRoute](https://playwright.dev/docs/api/class-websocketroute).

Search result only:
- [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel): ports, limits.
- [Hetzner price change](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/) (did not load), [bitdoze](https://www.bitdoze.com/hetzner-cloud-cost-optimized-plans/): prices, availability.
- [Federal Register page](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule): amendments.
- [ICO scope](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/services-covered-by-this-code/) (refused the fetch), [ICO edtech](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/the-children-s-code-and-education-technologies-edtech/).
- [Apple forum](https://developer.apple.com/forums/thread/822200), [WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=253172): memory reports. [AudioSession type](https://developer.mozilla.org/docs/Web/API/AudioSession/type): silent switch.
- [Three.js disposal manual](https://threejs.org/manual/en/how-to-dispose-of-objects) (did not load).
- [Fitch 1997 record](https://scilit.com/publications/104e12284a20bdec0e0ed9edd7834cf6): formants and size.
