# Learning Roadmap — From Zero to Comfortable with VoIP/IVR

**Goal:** take an engineer who has never touched telephony and turn them
into someone who can build, debug, and extend systems like `genz-ivr`.

**Companion doc:** [CONCEPTS.md](CONCEPTS.md) — a plain-English
encyclopedia of every telephony concept mentioned anywhere in this
roadmap. When a term confuses you, look it up there first.

This file is a *map*, not a course. Work through it in order — each
stage unlocks the next. Expect roughly **4–8 weeks** at a few hours a
week, depending on how deep you go.

---

## Stage 0 — Foundations you already half-know (1 week)

You can't learn telephony without these. Most engineers already know
pieces; fill the gaps.

| Topic | Why it matters here | Learn it |
|---|---|---|
| **How the internet works** — IP addresses, ports, UDP vs TCP, NAT | Every bug in this stack is an IP/port/NAT problem | *Computer Networking: A Top-Down Approach* (free PDF everywhere) or Cisco Networking Academy free courses |
| **DNS** | `freeswitch` inside docker resolves via Docker DNS; real deployments resolve hostnames | Any DNS chapter — you just need A records and SRV records conceptually |
| **XML** | FreeSWITCH's entire config system is XML | MDN XML tutorial (30 min) |
| **Regex** | Every dialplan `expression="^8000$"` is a regex | regexone.com — free interactive lessons |
| **Linux CLI** | `docker exec`, `tail`, `grep` — daily tools | linuxjourney.com |
| **Lua basics** | Our IVR brain is ~60 lines of Lua | lua.org official PIL (first 4 chapters) or "Programming in Lua" free first edition |

**Check yourself:** can you explain what happens when you type a URL and
press enter? If yes, move on.

---

## Stage 1 — Understand what a phone call IS (1 week)

Telephony has its own vocabulary. Learn these terms until they're
boring — they're 90% of what people say in meetings.

### Must-know concepts

- **PSTN** — the old copper/fiber phone network. "The phone company."
- **VoIP** — voice over IP. Instead of dedicated circuits, voice is
  just packets on the internet.
- **SIP** — *Session Initiation Protocol*. The text messages that set
  up, manage, and tear down calls. Not the audio itself — the
  "negotiation."
- **RTP** — *Real-time Transport Protocol*. The actual audio packets.
- **SDP** — the section inside a SIP message describing the audio
  (codec, IP address, port).
- **Codecs** — audio compression formats: `PCMU`/`PCMA` (the classic
  telephone ones), `G.722`, `Opus`, `GSM`.
- **DTMF** — touch-tone beeps; how callers "press 1".
- **PBX** — a private phone switch (what FreeSWITCH *is*).
- **SIP trunk / gateway** — connecting your PBX to the outside phone
  network (Twilio, a SIP provider, etc.).
- **Softphone** — a phone app. Zoiper, Linphone, MicroSIP.
- **Registrar / proxy / SBC** — SIP server roles. Kamailio is all three.

### Best free resources

1. **"VoIP For Dummies" concepts via YouTube** — search "what is SIP
   protocol explained" — pick a 10-min video, watch twice.
2. **SIP in 60 seconds style explainers** — search YouTube for
   "SIP call flow" and watch a real INVITE → 200 OK → ACK → BYE
   exchange. Seeing one full call setup demystifies everything.
3. **The SIP RFC is actually readable** — RFC 3261 is the spec. Don't
   read it cover to cover; read the call-flow section and the message
   format section once you know the vocabulary.
4. **Twilio's SIP primer** — free docs explaining SIP concepts with
   diagrams (docs.twilio.com → SIP).

### Hands-on

- Install **Wireshark** on your machine.
- `python3 scripts/test_call.py 8000` while capturing on `lo` —
  filter `sip or rtp`. **This is the single best learning moment in
  the whole roadmap.** You'll literally watch your own test call
  happen: INVITE, 100 Trying, 200 OK, ACK, RTP packets flowing.
- In Wireshark: right-click an RTP packet → *Decode As → RTP*. Watch
  the DTMF events decode as "telephone-event".
- Capture a second call to `9999` (echo) and compare — same signaling,
  different dialplan outcome.

### Go deeper on the call flow

Once you've watched one call, learn to *read* any SIP trace:

- Every request has a **branch** parameter — that's how retransmissions
  and loops are detected.
- `Via` headers = the return path (each proxy adds itself).
- `From`/`To` tags = dialog identity. `Call-ID` + both tags = unique
  call.
- `CSeq` = ordering within a dialog (INVITE is 1, re-INVITE is 2...).
- `Contact` = where to send *in-dialog* requests (BYE, ACK). This is
  why FreeSWITCH's `ext-sip-ip` matters — it controls the Contact.
- `Record-Route` = proxies that want to stay in the path insert
  themselves here. We don't use it — that's why our ACK/BYE go
  directly to FreeSWITCH.

Practice: take the INVITE your `test_call.py` sends, change the port
to `5080` (`--direct`), and diff the two Wireshark captures. One hop
through Kamailio vs direct — you'll *see* what the proxy adds.

---

## Stage 2 — Docker fluency (3–4 days)

You don't need to be a Docker expert, but you need to be *fluent enough
to debug*. Everything in this repo runs in containers.

Learn:

- `docker compose up/down/ps/logs/restart/build`
- `docker exec -it <container> <cmd>` — getting inside a running box
- `docker compose logs -f` — reading logs live
- Images vs containers vs volumes (volumes = shared folders — that's
  how `sounds/` and `data/` appear inside FreeSWITCH)
- Port publishing (`- "5060:5060/udp"` = host port → container port)
- Docker DNS — containers reach each other by service name
  (`freeswitch:5080`)

### Resources

- **Docker's own "Get Started"** — docs.docker.com/get-started (2 hours)
- **Play with Docker** — play-with-docker.com, free browser sandboxes
- Practice: `docker run -it ubuntu bash`, then `exit`, `docker ps -a`

---

## Stage 3 — Go deep on THIS repo (1–2 weeks)

This is where it clicks. Work through `TUTORIAL.md` Part 4's exercises,
then extend beyond them:

### Level 1 — Comfortable (do all of these)

- [ ] Change a prompt `.wav` and hear it on a call
- [ ] Add a 4th question to `ivr_qa.lua`
- [ ] Add branching: `if answers.q1 == "5" then ... end`
- [ ] Make an invalid answer loop forever until valid
- [ ] Record a voice answer instead of digits (`record` app)
- [ ] POST answers to a webhook instead of CSV (mod_curl is loaded)
- [ ] Add a second IVR on extension `8001` with different questions

### Level 2 — Confident

- [ ] Register a second softphone and `bridge` calls between them
- [ ] Add time-based routing ("press 1 for support hours...")
- [ ] Play different prompts based on caller ID
- [ ] Store answers in Postgres via Lua SQL
- [ ] Read FreeSWITCH's channel variables (`show channels`, `uuid_dump`)

### Level 3 — Dangerous (you're ready for real work)

- [ ] Put FreeSWITCH behind a real SIP trunk (a free Twilio trial
      account gives you one)
- [ ] Make an actual phone call from your mobile network into the IVR
- [ ] Add ESL (Event Socket) control — a small script that watches
      calls and reacts (the `debo_backend` project does exactly this)
- [ ] Read `freeswitch.xml`, `vars.xml`, and understand the include
      chain cold

---

## Stage 4 — The reference shelf (bookmark these)

| Resource | What it's for |
|---|---|
| **freeswitch.org/confluence** | THE official docs — dialplan, every application, every module |
| **mod_sofia docs** | SIP profile settings — every param explained |
| **mod_lua docs + `session:` API** | every Lua method available on a call |
| **ClueCon YouTube channel** | FreeSWITCH's annual conference — real talks, real code |
| **forum.signalwire.community** | where FreeSWITCH experts actually answer questions |
| **RFC 3261 (SIP), RFC 3550 (RTP), RFC 4733 (DTMF)** | the actual standards — dry but definitive |
| **Kamailio docs** (kamailio.org) | the proxy's full config reference |
| **Wireshark wiki** | protocol dissector docs |
| **RFC 8866 (SDP)** | the media-negotiation spec — short and readable |
| **Asterisk docs** (docs.asterisk.org) | the other big PBX — worth browsing even if you stay on FS |
| **Twilio docs — SIP trunking** | how real carriers connect; best "production-shaped" SIP reference |
| **WebRTC samples** (webrtc.github.io/samples) | if you go toward browser voice later |

**Golden rule of docs:** the official docs are reference, not
teaching. Read *this repo's* TUTORIAL.md and CONCEPTS.md first to
learn the shape of things, then use official docs to look up
specifics.

---

## Stage 5 — Keep going (the real career path)

Telephony/VoIP skills that compound:

- **WebRTC** — voice/video in browsers (FreeSWITCH does this via
  `mod_verto`). If your team ever builds "call from the website"
  features, this is it.
- **Asterisk/FreePBX** — the other big PBX world; knowing both makes
  you dangerous. Same concepts (dialplan, channels, AGI/ARI ≈ Lua/ESL),
  different vocabulary.
- **Kamailio deeper** — load balancing, RTP proxying (`rtpengine`),
  fraud prevention — this is its own specialty.
- **Contact center concepts** — queues, agents, ACW, dispositions —
  what "real" IVR deployments grow into.
- **STIR/SHAKEN** — the caller-ID authentication framework carriers
  now require.
- **SIP security** — TLS, SRTP, digest auth — currently our lab runs
  wide open (fine for learning, never for production).
- **Recording & compliance** — call recording laws vary by country;
  Ethiopia/EU rules differ. Know before you record real callers.
- **Analytics on calls** — ESL events → warehouse → dashboards.
  "Which questions do callers fail?" is a data question, not a
  telephony one.

### Adjacent skills that pay off immediately

- **A scripting language for ESL** — Node.js or Python controlling
  FreeSWITCH via Event Socket is *the* production pattern. Our
  `debo_backend` IVR app is exactly this. ESL = commands in, events
  out; learn it and you can build any call-flow logic without touching
  dialplan XML.
- **HTTP APIs from Lua** — `mod_curl` is already loaded; posting
  answers to a webhook is 10 lines.
- **Audio basics** — sample rates (8kHz phone vs 16k/48k web), mono vs
  stereo, WAV vs MP3 vs Opus. Why our prompts are 8kHz WAV.
- **Basic networking debugging** — `tcpdump`, `ss -ulnp`, reading a
  pcap. When a call fails, *someone* has to look at the packets.

---

## Stage 6 — Capstone ideas (pick one)

Once Level 2 in Stage 3 feels comfortable, build one of these — each
is a real-world-shaped project:

1. **Callback survey system** — IVR calls customers back, collects
   satisfaction scores, posts to an API. (Outbound calls via
   `originate`.)
2. **Agent-assist demo** — caller hits IVR, presses "agent", gets
   bridged to a registered softphone; screen-pop shows their answers.
3. **Multilingual menu** — prompt in English/Amharic/Afaan Oromo,
   language chosen by first keypress.
4. **After-hours bot** — business-hours check → human queue during
   work hours, full IVR + voicemail after.
5. **ESL dashboard** — tiny web page showing live calls, answered/
   hung-up events, and today's survey count — all fed by ESL events.

---

## Suggested weekly rhythm

| Week | Focus |
|---|---|
| 1 | Stage 0 gaps + watch one "SIP call flow" video 3× |
| 2 | Stage 1 concepts + Wireshark your own test call |
| 3 | Docker fluency + get the repo running on your machine |
| 4 | TUTORIAL.md Part 4 exercises 1–3 |
| 5 | Exercises 4–6 + start Level 1 items from Stage 3 |
| 6+ | Level 2 items, pick a specialty (Lua deep-dive, Kamailio, or WebRTC) |

---

## How to actually learn (not just read)

1. **Type the config yourself.** Don't copy-paste `kamailio.cfg` —
   write it line by line. Muscle memory for config is real learning.
2. **Break it on purpose.** Every exercise in TUTORIAL.md Part 4 is a
   deliberately broken thing to fix. Debugging is the skill.
3. **Read logs like they're email.** `freeswitch.log` tells you
   everything that happened. Get fluent in its vocabulary.
4. **Teach it.** The best test: explain SIP vs RTP to a teammate in
   one minute. If you can't, you don't know it yet.
5. **Small wins daily.** One new extension, one new prompt, one new
   log line understood — compounding beats cramming.
