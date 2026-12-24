# The Complete Learning Guide — Zero to VoIP/IVR Engineer

**Who this is for:** a developer on the Genz team who has built web
apps but has never touched telephony, SIP, or voice systems.

**What this is:** not a link list — a real course. Every stage explains
*what things are and why they exist* in plain English, then tells you
exactly what to do with your hands. Follow it in order. Expect 6–10
weeks at a few hours a week.

**Companion docs in this repo:**

- `TUTORIAL.md` — build the genz-ivr lab (do this FIRST)
- `CONCEPTS.md` — the telephony encyclopedia (bookmark forever)
- `AGRIX-IVR.md` — the real product this all leads to

---

# PART 0 — PREREQUISITES: WHAT YOU MUST ALREADY KNOW

> **📖 Full plain-English lesson: [PREREQUISITES.md](PREREQUISITES.md)** —
> every concept below taught from zero with analogies and
> check-yourself exercises. Read it first if any box feels shaky.

Before starting anything below, check yourself against this list.
**If you're a backend/web engineer, you already know most of it** —
this section shows you exactly how your existing knowledge maps onto
telephony, so nothing feels alien.

## The web-server analogy (read this first)

You already run systems where a client sends a request, a server
decides what to do, and a response comes back. VoIP is the same
shape — the packets just have different names:

| You already know (web/backend) | The telephony equivalent | What's different |
|---|---|---|
| HTTP request → response | **SIP** messages (INVITE → 200 OK → BYE) | SIP is a *conversation*, not one request/response — calls have state (dialogs), timers, retransmissions |
| Reverse proxy (nginx/HAProxy) | **Kamailio** | Same job: receive requests, route them onward. Kamailio speaks SIP instead of HTTP |
| Application server / route handler | **FreeSWITCH dialplan + Lua script** | Same job: "when X happens, do Y" — except it also moves audio |
| `GET /api/orders` → handler | `destination_number=8000` → extension → Lua | Pattern-match on the "URL" (dialed number), then run logic |
| HTTP status codes (200/404/500) | SIP response codes (100/180/200/404/486/500) | Nearly identical idea: 2xx success, 4xx caller error, 5xx server error |
| TCP connection | SIP over UDP *or* TCP; **RTP** media stream | SIP rides UDP mostly; RTP is a separate continuous stream — like a WebSocket that only carries audio numbers |
| Session / cookies | SIP **dialog** (Call-ID + From/To tags) | A "call" is a stateful conversation both sides must track symmetrically |
| `localhost:3000` port | `5060` (SIP), `5080` (FS SIP), `8021` (ESL), RTP port range | Same concept — just memorize the four that matter here |
| NAT / port forwarding | Same NAT — the #1 VoIP headache | Identical problem: private IPs can't be reached from the internet |
| Webhook / callback | ESL events, `mod_curl`, `originate` | Same pattern: "tell my backend when something happens" |
| JSON body | **SDP** (the audio negotiation part of SIP) | SDP is key-value text: "I'll send PCMU audio to this IP:port" |

**The one genuinely new idea:** in web apps the request *contains*
everything. In telephony, signaling (SIP) and media (RTP) are two
separate conversations on two separate ports — like HTTP headers
riding a different highway than the file download. Keep that split
in your head and nothing else is strange.

## The checklist

You can start **right now** if you can do all of these:

- [ ] Explain what an IP address and a port are (60-second answer)
- [ ] Know TCP vs UDP at the "reliable vs fast" level
- [ ] Know what NAT does and why it breaks peer-to-peer stuff
- [ ] Have sent/received an HTTP request and read a response
- [ ] Read basic XML without fear (`<tag attr="value">`)
- [ ] Write a `^regex$` pattern or two
- [ ] Use `cd`, `ls`, `cat`, `tail -f`, `docker ps`, `docker logs` without thinking
- [ ] Have written ~20 lines of any scripting language (Lua will feel familiar)

**If any box is unchecked:** Part B below is exactly the filler for
it. None of these take more than a day each.

## What you do NOT need to know yet

- Anything about telephony history (PSTN, TDM, SS7 — nice trivia, not required)
- Asterisk, FreePBX, 3CX, or any other PBX
- WebRTC (that's a later stage)
- Anything about SIP trunks/carriers (until Sprint 4 of AGRIX)
- Linux sysadmin depth — `docker exec` + `tail -f` covers 95% of debugging

---

# PART A — THE BIG PICTURE (read once, ~30 min)

Before any commands or jargon, understand the shape of the whole
world. Everything below is detail on these five sentences.

## A1. What a "phone call" actually is (in 2026)

There are two completely separate conversations happening every time
someone calls anyone:

**Conversation 1 — Signaling.** Tiny text messages negotiating the
call: *"I'd like to call 8000." "OK, ringing…" "They answered, here's
how to send audio." "Bye."* This is **SIP**. It's just text — you can
read it, and it's way simpler than people make it sound.

**Conversation 2 — Media.** A continuous stream of audio packets.
This is **RTP**. It's firehose data — thousands of small packets per
minute carrying your voice as compressed numbers.

**Why they must be separate:** signaling is tiny and reliable (you
can't lose the "goodbye" message), media is huge and lossy (dropping
audio packets just sounds like a tiny glitch). Different tools for
different jobs.

## A2. Who plays which role

In our lab — and in most real systems — there are exactly two
programs:

| Program | Job | Analogy |
|---|---|---|
| **Kamailio** | SIP routing: who registers where, where to forward calls | The **receptionist** |
| **FreeSWITCH** | Everything else: answer calls, play audio, record, run logic, bridge calls | The **whole back office** |

The receptionist never hears your voice. The back office never decides
*which* phone gets the call — it just does whatever the call needs.

## A3. What an IVR is

**IVR = Interactive Voice Response.** Any system where a computer
answers the phone. Strip away the magic and it's always the same loop:

```
play a prompt → collect input → decide what to do → repeat → hang up
```

"Input" can be keypresses (our genz-ivr lab: DTMF digits) or speech
(the AgriX product: the farmer just talks). Same loop, different
sensor.

## A4. Why Docker

Both programs are big, old C codebases with dozens of config files.
Installing them natively is a nightmare of dependencies. **Docker**
packages each program with everything it needs into a sealed "image,"
then runs it as a "container" — like a shipping container for software.
`docker compose up` starts the whole system; `down` removes it. Your
laptop stays clean.

## A5. The one file to rule them all

When something breaks — and it will — you have exactly three tools:

1. `docker compose logs -f` — what the programs are saying
2. `fs_cli` inside FreeSWITCH — ask the server itself
3. **Wireshark** — watch the actual packets on the wire

90% of telephony debugging is "read the log, find the UUID, read that
call's story." Learn this habit early and nothing scares you.

---

# PART B — STAGE 0: THE UNSEXY FOUNDATIONS (Week 1)

You can't debug what you can't see. These are the basics every
backend engineer already half-knows — fill the gaps.

## B1. How the internet actually works (the 20-minute version)

- **IP address** — a device's address. `192.168.1.50` = private
  (inside your house/network), `8.8.8.8` = public (the internet).
- **Port** — an app's mailbox on a device. One IP can run many apps;
  the port says which one. SIP lives on `5060`, HTTP on `80`, RTP on
  whatever range we configure.
- **UDP vs TCP** — TCP is certified mail (retransmits lost packets,
  guaranteed order). UDP is a postcard (fast, no guarantees). **SIP
  can use either; RTP always uses UDP** because a retransmitted audio
  packet is useless — it's already late.
- **NAT** — your router hides private IPs behind one public IP. Works
  fine for web browsing (you start every connection), breaks phone
  calls (both sides send packets to each other). This is *the*
  fundamental VoIP problem — we'll spend real time on it in Stage 2.

**Exercise:** `ip a` on your machine, find your LAN IP. That's the
address other devices on your Wi-Fi use to reach you — the same
concept as `FS_EXT_IP` in our compose file.

## B2. DNS — names → addresses

`freeswitch` inside docker resolves to `172.21.0.2` because Docker
runs a tiny DNS server. Real systems resolve `sip.example.com` to a
server IP. You don't need DNS mastery — just know *something* turns
names into IPs, and when it fails you get "could not resolve"
errors (we saw exactly this debugging Kamailio).

## B3. XML — the config language of telephony

FreeSWITCH's entire config is XML. You don't need to be an XML expert
— just recognize the pattern:

```xml
<thing attribute="value">
  <child>text</child>
</thing>
```

And that `<X-PRE-PROCESS>` lines are FreeSWITCH's templating — they
inject variables before the XML is parsed. Read `vars.xml` and
`freeswitch.xml` in the repo and you'll see it.

## B4. Regex — the pattern-matching mini-language

Every dialplan rule is a regex. The five you'll use daily:

| Pattern | Means |
|---|---|
| `^8000$` | exactly "8000" — nothing before or after |
| `^8\d{3}$` | 8 followed by exactly 3 digits |
| `\d+` | one or more digits |
| `^\+251\d+$` | Ethiopian numbers starting +251 |
| `(.*)@(.*)` | capture two parts of a string |

**Exercise:** regexone.com — do the first 10 free lessons. 30 minutes,
permanent skill.

## B5. Linux CLI survival kit

```bash
docker compose ps          # what's running
docker compose logs -f     # watch output live (Ctrl+C exits)
docker exec -it <name> sh  # get a shell inside a container
tail -f file.log           # follow a log file
grep "pattern" file        # find lines matching a pattern
awk '{print $1}'           # grab a column (we use it for UUIDs)
```

That's 90% of what you'll type. linuxjourney.com if you want more.

## B6. Lua basics (only what our IVR uses)

Our `ivr_qa.lua` uses maybe 5% of Lua. You need:

```lua
local x = 5                    -- variable
if x > 3 then ... end          -- condition
for i = 1, 3 do ... end        -- loop
function name(a, b) ... end    -- function
local t = {}                   -- table (array/dict)
t.key = "value"
"string " .. var               -- concatenation
string.format("%s,%s", a, b)   -- formatting
```

Read lua.org's first 4 chapters of "Programming in Lua" (free online).
That's plenty.

**Stage 0 done when:** you can explain IP/port/NAT in one sentence each,
write a regex for "any 4-digit number," and read a Lua `if` block.

---

# PART C — STAGE 1: WHAT A PHONE CALL IS (Week 2)

This is the stage that makes everything else click. Don't skip it.

## C1. SIP — the signaling protocol

**SIP = Session Initiation Protocol.** It's how endpoints negotiate
calls. Plain text. HTTP-like. Here's a real call setup — this is the
single most important thing in this entire guide:

```
Your phone                          FreeSWITCH (via Kamailio)
     │                                      │
     │── INVITE sip:8000@ivr.lab ──────────►│  "I want to call 8000"
     │                                      │  (includes SDP: "I can
     │                                      │   do PCMU audio on
     │                                      │   port 40000")
     │◄── 100 Trying ──────────────────────│  "got it, working on it"
     │◄── 180 Ringing ─────────────────────│  "call is progressing"
     │◄── 200 OK ──────────────────────────│  "answered! here's my
     │    (includes SDP answer:             │   audio info: PCMU,
     │     codec, IP, port)                 │   port 16400)"
     │── ACK ─────────────────────────────►│  "confirmed, media starts"
     │                                      │
     │═══════ RTP audio flows ══════════════│  voice packets, both ways
     │                                      │
     │── BYE ─────────────────────────────►│  "hanging up"
     │◄── 200 OK ───────────────────────────│  "bye"
```

### The messages you'll see forever

| Message | Meaning | When |
|---|---|---|
| `INVITE` | "I want to call X" | starts every call |
| `100 Trying` | "received, working on it" | instant ack |
| `180 Ringing` / `183 Session Progress` | "it's ringing / early media" | before answer |
| `200 OK` | "success" | answer, or response to BYE/etc |
| `ACK` | confirms the 200 OK for INVITE | handshake completes |
| `BYE` | "I'm hanging up" | ends the call |
| `CANCEL` | "never mind, stop ringing" | caller gave up pre-answer |
| `REGISTER` | "remember where to find me" | phone check-in |
| `OPTIONS` | "what can you do?" | health checks |

### Response codes — memorize the important ones

`200` success · `400` bad request · `401/407` auth needed · `403`
forbidden · `404` number doesn't exist · `480` unavailable · `486` busy
· `487` request cancelled · `488` codec mismatch · `5xx` server broke.

When a call fails, the code tells you which layer broke: `404` =
dialplan/routing, `488` = codec mismatch, `5xx` = server error,
`403` = ACL/auth rejected it.

### SIP message anatomy (so you can read raw SIP)

```
INVITE sip:8000@ivr.lab SIP/2.0        ← request line: method + target
Via: SIP/2.0/UDP 127.0.0.1:5099;branch=z9hG4bK-abc   ← return path
From: <sip:1001@ivr.lab>;tag=xyz       ← who's calling (+ dialog tag)
To: <sip:8000@ivr.lab>                 ← who's being called
Call-ID: abc123@ivr.lab                ← unique ID for this call
CSeq: 1 INVITE                         ← sequence number in dialog
Contact: <sip:1001@127.0.0.1:5099>     ← where to send in-dialog msgs
Max-Forwards: 70                       ← loop prevention
Content-Type: application/sdp          ← body is SDP
Content-Length: 200
                                              ← blank line ends headers
v=0 ... (SDP body)                          ← the audio description
```

You don't need to memorize this — but after Stage 3 you'll read SIP
traces in Wireshark and this anatomy will make sense.

## C2. RTP — the audio firehose

Once SIP says "OK," audio flows via **RTP** (Real-time Transport
Protocol). UDP packets, ~50 per second, each carrying ~20ms of voice.

Each RTP packet header:

```
[version+type][payload type][sequence #][timestamp][SSRC][audio bytes]
```

- **Payload type** — which codec: `0`=PCMU, `8`=PCMA, `101`=DTMF events
- **Sequence #** — receiver reorders dropped packets
- **Timestamp** — receiver knows when to play each packet (jitter buffer)
- **SSRC** — stream identifier (useful in conferences)

**RTP port ranges:** every call needs its own UDP port pair. That's
why FreeSWITCH publishes `16384-16484` — ~120 possible concurrent
calls in our lab.

## C3. SDP — how they agree on audio

Before RTP flows, the two sides negotiate *how* to send audio via
**SDP** (Session Description Protocol) — a small text block inside
the SIP messages:

```
m=audio 40000 RTP/AVP 0 8 101     ← port + codec preference list
a=rtpmap:0 PCMU/8000              ← payload 0 = PCMU @ 8kHz
a=rtpmap:8 PCMA/8000              ← payload 8 = PCMA @ 8kHz
a=rtpmap:101 telephone-event/8000 ← payload 101 = DTMF
a=sendrecv                        ← audio flows both ways
```

**Offer/answer:** caller sends an *offer* ("here's what I can do"),
answerer replies with an *answer* ("here's what I'll accept" — always
a subset). Mismatch → `488 Not Acceptable`.

**Why this matters:** the IP in SDP (`c=IN IP4 ...`) is where the
receiver sends audio. If FreeSWITCH advertises its docker-internal IP
instead of a reachable one → one-way audio or silence. **This is the
#1 VoIP bug in existence.**

## C4. DTMF — how "press 1" travels

Two ways:

1. **RFC 4733 / telephone-event** — special RTP packets (payload type
   101). What modern phones and our `test_call.py` use. Clean.
2. **In-band audio** — actual beep frequencies mixed into the audio
   stream (697Hz+1209Hz = "1"). Old modem style; `mod_spandsp`
   detects it.

`RECV DTMF 1:1600` in the FreeSWITCH log = a keypress arrived. If you
see SIP+RTP working but no `RECV DTMF`, the endpoint is sending the
wrong kind or the payload type isn't negotiated.

## C5. Codecs — compressing voice

Voice is 8000 samples/sec × 16 bits = ~256 kbps raw. Codecs compress
it:

| Codec | Bitrate | Where |
|---|---|---|
| **PCMU (G.711 µ-law)** | 64 kbps | classic phone quality, everywhere |
| **PCMA (G.711 A-law)** | 64 kbps | same, different region |
| **G.722** | 64 kbps | better quality wideband |
| **G.729** | 8 kbps | bandwidth-hungry links |
| **Opus** | 6–510 kbps | modern, best quality/size (WebRTC) |
| **GSM** | 13 kbps | old mobile standard |

Our profile prefers `PCMU,PCMA,G722` — safe choices every softphone
supports. Opus is what you'd add for web/mobile apps later.

## C6. NAT — the problem that never dies

**NAT** = your router rewrites private IPs (192.168.x.x) to one public
IP for outbound traffic. Browsing works because *you* start every
connection. Phone calls break because **both sides send packets to
each other simultaneously** — RTP is peer-to-peer from packet #1.

The fixes (in order of preference):

- **STUN/ICE** — endpoints discover their public IP and try multiple
  paths (WebRTC's answer)
- **TURN** — relay server forwards media when direct fails (last
  resort)
- **SBC/proxy with media relay** — Kamailio+rtpengine or FreeSWITCH
  itself relays RTP so endpoints only talk to the server
- **Port publishing** — what Docker does for us: `16384-16484/udp`
  forwarded into the container. Our "NAT traversal" is docker's.

**The symptom to memorize:** *one-way audio* = SDP or NAT problem.
Hear them, they can't hear you → check what IP FreeSWITCH advertised.

## C7. Do this NOW — watch your own call

This is the single best hour of the whole roadmap:

```bash
# terminal 1 — start capture
sudo tcpdump -i lo -w /tmp/call.pcap udp port 5060 or udp portrange 16384-16484

# terminal 2 — place the call
cd genz-ivr && python3 scripts/test_call.py 8000

# open /tmp/call.pcap in Wireshark
```

Filter `sip` → watch INVITE → 100 → 200 OK → ACK → BYE, with SDP
bodies you can now read. Filter `rtp` → see the audio firehose.
Filter `rtp && dtmf`... actually telephone-events show as payload
101 — click one and Wireshark decodes the DTMF digit for you.

**This is the moment telephony stops being magic.**

**Stage 1 done when:** you can sketch the INVITE→200→ACK→BYE flow from
memory, name what SDP does, and explain why one-way audio happens.

---

# PART D — STAGE 2: DOCKER FLUENCY (Week 3, 3–4 days)

You don't need Docker mastery — you need *debugging fluency*. Four
concepts:

## D1. Images vs containers vs volumes

- **Image** — the recipe (Dockerfile → baked program+deps). Read-only.
- **Container** — a running instance of an image. Writable layer on top.
- **Volume** — a shared folder between host and container (or between
  containers). `./sounds` → `/usr/share/freeswitch/sounds/ivr` is a
  bind mount; `./data` → `/data` is how `responses.csv` appears on
  your machine.

## D2. The commands you'll actually use

```bash
docker compose up -d --build   # build images + start everything
docker compose down            # stop + remove containers
docker compose ps              # status
docker compose logs -f         # live logs (all services)
docker compose logs -f freeswitch   # just one
docker compose restart freeswitch   # bounce one service
docker exec -it genz-freeswitch fs_cli   # shell into FS
docker exec genz-freeswitch fs_cli -x "status"  # one-shot command
```

## D3. Port publishing — the door analogy

`"5060:5060/udp"` = "host port 5060 forwards to container port 5060."
Your softphone hits `127.0.0.1:5060` → docker forwards into the
Kamailio container. `"16384-16484:16384-16484/udp"` = a *range* —
every call needs a different RTP port, so we publish a whole block.

## D4. Docker DNS — containers by name

Containers on the same compose network resolve each other by service
name: `freeswitch` → `172.21.0.2`. That's why Kamailio's config says
`freeswitch:5080` — it's a hostname, not an IP. When you see
"could not resolve freeswitch," the FS container is down.

**Practice drills:**

- `docker compose down && up -d` — feel the lifecycle
- `docker exec -it genz-freeswitch sh` then `ls /etc/freeswitch`
- Break something: stop FS, try a call, watch Kamailio's error, start
  FS again
- `docker compose logs --tail 50 freeswitch` after a failed call

**Stage 2 done when:** you can bring the stack up/down from memory,
exec into containers, read compose logs, and explain what a volume is.

---

# PART E — STAGE 3: GO DEEP ON genz-ivr (Weeks 4–5)

This is where theory becomes skill. Work through every exercise in
`TUTORIAL.md` Part 4, then these deeper ones.

## E1. The exercises (in order)

1. **Change a prompt** — generate a new `q1.wav`, call, hear it.
   *Lesson: prompts are just files.*
2. **Add a 4th question** — copy an `ask()` block. *Lesson: the
   pattern scales.*
3. **Branch on answers** — `if answers.q1 == "5" then ... end`.
   *Lesson: it's just Lua.*
4. **Invalid input** — press `9`, hear `invalid.wav`, retry loop.
   *Lesson: regex + tries = free validation.*
5. **Break the RTP path** — remove the port range, rebuild, hear
   silence. *Lesson: SIP and RTP are separate; signaling can succeed
   while media is dead.*
6. **Read a call's life story** — `tail -f` the log during a call,
   find the UUID, read top to bottom. *Lesson: logs tell the truth.*

## E2. Level up: things to build on top

**Level 1 — comfortable:**

- [ ] 4th question with different regex
- [ ] Branching: different follow-up if Q1 = 5 vs 1–4
- [ ] Voice recording instead of digits (`record` app — see
      AGRIX-IVR.md)
- [ ] POST answers to a webhook instead of CSV
- [ ] Second IVR on `8001` with different questions

**Level 2 — confident:**

- [ ] Bridge two registered softphones through the dialplan
- [ ] Caller-ID-based greeting ("Hi 1001...")
- [ ] Time-based behavior (different prompts by hour)
- [ ] Answers into Postgres via Lua
- [ ] Read `show channels` and `uuid_dump` in fs_cli

**Level 3 — dangerous:**

- [ ] Real SIP trunk (free Twilio trial) → actual phone call from
      your mobile into the IVR
- [ ] ESL script: watch call events, react programmatically
- [ ] Read `freeswitch.xml` include chain cold — know what loads what

## E3. The debugging methodology (memorize this)

When a call fails:

```
1. docker compose ps            → is everything Up?
2. docker compose logs -f       → what did each side say?
3. fs_cli -x "show calls"       → is the call even there?
4. grep <uuid> freeswitch.log   → read that call's whole story
5. Wireshark                    → did the packets actually flow?
6. Check the last thing that changed → it's almost always that
```

**Stage 3 done when:** you can add a feature to the IVR without
looking at the tutorial, and debug a failed call using the log
without help.

---

# PART F — STAGE 4: THE REFERENCE SHELF (ongoing)

Bookmark these. Use them as lookup, not cover-to-cover reading.

| Resource | What it's for | Level |
|---|---|---|
| **freeswitch.org/confluence** | THE docs — every app, every module, every param | reference |
| **mod_sofia docs** | SIP profile settings explained | reference |
| **mod_lua `session:` API** | every Lua method on a call | reference |
| **RFC 3261** | the SIP spec — dry but definitive | deep |
| **RFC 3550** | RTP spec | deep |
| **RFC 4733** | DTMF spec | deep |
| **RFC 8866** | SDP spec — short, readable | medium |
| **kamailio.org docs** | proxy config reference | reference |
| **forum.signalwire.community** | where FS experts answer | help |
| **ClueCon YouTube** | FS conference talks — real code | inspiration |
| **docs.asterisk.org** | the other PBX — same concepts | comparison |
| **Twilio SIP docs** | production-shaped SIP reference | practical |
| **webrtc.github.io/samples** | if you go browser-voice later | future |

**How to use docs:** official docs are dictionaries, not textbooks.
Learn the shape from THIS repo's docs first, then look up specifics.

---

# PART G — STAGE 5: KEEP GROWING (the career path)

Telephony skills that compound:

- **WebRTC** — voice/video in browsers (`mod_verto` in FS)
- **Asterisk/FreePBX** — the other PBX world; same concepts, different
  words. Knowing both makes you dangerous.
- **Kamailio deep** — `rtpengine` media relay, `dispatcher`
  load-balancing, fraud prevention — its own specialty
- **Contact center** — queues, agents, dispositions — what "real"
  deployments grow into
- **STIR/SHAKEN** — caller-ID authentication, increasingly mandatory
- **SIP security** — TLS, SRTP, digest auth (our lab is wide open —
  fine for learning, never for production)
- **ESL/event-driven architecture** — the production pattern:
  Node/Python app listening to call events and controlling calls.
  `debo_backend`'s IVR app is exactly this.
- **Call analytics** — ESL events → database → "which questions do
  callers fail?" is a data question
- **Recording compliance** — laws differ by country; know before you
  record real callers

### Capstone projects (pick one when Level 2 feels easy)

1. **Callback survey** — IVR calls customers, collects scores, posts
   to an API (outbound `originate`)
2. **Agent-assist** — IVR → "press for agent" → bridge to a registered
   softphone, with screen-pop of their answers
3. **Multilingual menu** — English/Amharic/Afaan Oromo by first key
4. **After-hours bot** — humans during work hours, IVR+voicemail after
5. **ESL dashboard** — live web page of current calls and today's
   survey count, fed by ESL events

---

# PART H — THE WEEKLY RHYTHM (suggested)

| Week | Focus |
|---|---|
| 1 | Part A + Stage 0 gaps (networking, regex, Lua basics) |
| 2 | Stage 1 — SIP/RTP/SDP/DTMF + Wireshark your own call |
| 3 | Stage 2 — Docker fluency + get repo running on YOUR machine |
| 4 | TUTORIAL.md exercises 1–3 |
| 5 | Exercises 4–6 + Level 1 items |
| 6 | Level 2 items + pick a specialty (Lua, Kamailio, or ESL) |
| 7+ | Capstone project or AGRIX-IVR.md Sprint 1–2 |

---

# PART I — HOW TO ACTUALLY LEARN (the meta part)

1. **Type configs yourself.** Don't copy `kamailio.cfg` — write it
   line by line. Muscle memory for config is real learning.
2. **Break things on purpose.** Every exercise is a deliberately
   broken thing to fix. Debugging IS the skill.
3. **Read logs before theorizing.** `freeswitch.log` tells you what
   actually happened. Form the habit.
4. **Watch packets.** Wireshark once a week. Telephony is a
   packet-level world; seeing it once changes your brain.
5. **Teach it.** Explain SIP vs RTP to a teammate in 60 seconds. If
   you can't, you don't know it yet.
6. **Small wins daily.** One new extension, one new prompt, one new
   log line understood — compounding beats cramming.
7. **Keep CONCEPTS.md open.** Every unfamiliar term → look it up there
   first, then official docs.

---

## Quick reference card (print this)

```bash
# lifecycle
cd genz-ivr
docker compose up -d --build     # start
docker compose down              # stop
docker compose logs -f           # live logs

# FreeSWITCH control
docker exec -it genz-freeswitch fs_cli   # interactive
docker exec genz-freeswitch fs_cli -x "reloadxml"   # ★ after edits

# test calls
python3 scripts/test_call.py 8000    # IVR survey
python3 scripts/test_call.py 9999    # echo
python3 scripts/test_call.py 100     # tone

# results + logs
cat data/responses.csv
docker exec genz-freeswitch tail -f /var/log/freeswitch/freeswitch.log
```

**The docs:** `TUTORIAL.md` = build it · `CONCEPTS.md` = understand the
words · `AGRIX-IVR.md` = build the real product · `RESOURCES.md` = the
curated external link shelf · this file = the path between them.
