# Telephony Concepts Explained Simply

**Purpose:** the vocabulary doc. When someone says "SIP," "dialog,"
"SDP offer," "NAT traversal," or "toll fraud" in a meeting — this file
is where you come to understand what they actually mean.

Read it top to bottom once (~45 min), then keep it bookmarked forever.
It's organized roughly from "what happens on a call" outward to "how
the industry works."

---

## Part 1 — What physically happens when someone calls you

Forget software for a second. A traditional phone call used to work
like this:

1. You pick up a handset → a switch closes a circuit → current flows →
   the other phone rings. Dedicated copper wire, one call per wire.
2. Your voice becomes an electrical signal on that wire.

That network is the **PSTN** (Public Switched Telephone Network) —
the "phone company" infrastructure that's been around since the 1800s.
It's circuit-switched: each call gets its own dedicated path.

**VoIP** (Voice over IP) threw that model away. Instead of dedicated
circuits, your voice is chopped into tiny packets and sent over the
regular internet, exactly like web traffic or video calls. The phone
company's job shrank to being "just another IP network."

Two consequences you'll hear people mention forever:

- **Latency** — packets take time to arrive. Under ~150ms sounds
  natural; over ~300ms conversations feel like a satellite call.
  Every VoIP design decision is secretly about latency.
- **Packet loss / jitter** — the internet drops and reorders packets.
  Codecs and buffers exist mostly to hide this.

---

## Part 2 — SIP: the conversation *about* the call

**SIP** (Session Initiation Protocol) is how two endpoints negotiate a
call. It's plain text — you can read it. A typical call:

```
Phone A                          Phone B (or a server)
   │── INVITE ────────────────────►│   "I'd like to call X"
   │◄── 100 Trying ───────────────│   "got it, working on it"
   │◄── 180 Ringing ──────────────│   "their phone is ringing"
   │◄── 200 OK ───────────────────│   "they answered! here's how to talk"
   │── ACK ───────────────────────►│   "great, confirmed"
   │═══════ RTP audio flows ══════►│   (the actual voice — NOT SIP)
   │── BYE ───────────────────────►│   "I'm hanging up"
   │◄── 200 OK ────────────────────│   "bye"
```

Key vocabulary:

- **INVITE** — "I want to call this number." The only request that
  sets up media.
- **Response codes** — `100` trying, `180` ringing, `200` OK (success),
  `404` not found, `486` busy, `480` unavailable, `486/603` rejected,
  `403` forbidden, `401/407` auth required, `488` not acceptable
  (codec mismatch), `5xx` server errors. You'll memorize these by
  living with them.
- **ACK** — confirms the `200 OK`. Part of the INVITE transaction.
- **BYE** — hangs up. Always gets a `200 OK` back.
- **CANCEL** — "never mind, stop ringing" (caller hangs up before
  answer).
- **REGISTER** — "hi, I'm extension 1001, remember where to find me."
  This is how a server learns a phone's current address — phones move
  (Wi-Fi → cellular), so they re-register periodically.
- **OPTIONS** — "what can you do?" — health checks, capability queries.

### The three SIP server roles (Kamailio does all of them)

- **Registrar** — stores REGISTER mappings (phone → current IP:port).
  Our `save("location")` line.
- **Proxy** — forwards SIP messages toward their destination without
  terminating them. Our `$ru` rewrite + `t_relay()`.
- **Redirect server** — answers with "try this other address instead"
  (a `3xx` response with a new location).

Real deployments also have **SBCs** (Session Border Controllers) —
Kamailio in NATted/enterprise setups acts as one: it hides internal
IPs, does NAT traversal, strips malformed traffic, and enforces policy.

### Dialogs, transactions, and dialogs vs transactions

Two terms that confuse everyone:

- **Transaction** — one request + its responses (e.g., one INVITE and
  everything up to the final response). Stateful proxies track these.
- **Dialog** — the whole call relationship once established: the
  INVITE, the 200 OK, the ACK, and every in-dialog request after
  (BYE, re-INVITE, INFO). Identified by the Call-ID + tags.

You don't need to implement these — just know they exist because logs
and docs use them constantly.

---

## Part 3 — SDP: how the two sides agree on audio

Before audio flows, the endpoints must agree on *how* to send it. That
negotiation happens inside the SIP messages via **SDP** (Session
Description Protocol) — a small text blob:

```
v=0
o=- 1 1 IN IP4 192.168.1.10
s=-
c=IN IP4 192.168.1.10        ← where to send audio
t=0 0
m=audio 40000 RTP/AVP 0 8 101 ← port + codec list + payload types
a=rtpmap:0 PCMU/8000          ← payload 0 = PCMU @ 8kHz
a=rtpmap:8 PCMA/8000          ← payload 8 = PCMA @ 8kHz
a=rtpmap:101 telephone-event/8000  ← payload 101 = DTMF events
```

Reading it: "send audio to 192.168.1.10:40000, prefer PCMU, also OK
with PCMA, and DTMF comes as payload type 101."

**Offer/answer model:** the caller sends an *offer* ("here's what I
can do"), the answerer sends an *answer* ("here's what I'll do"). The
answer is a subset of the offer — the answerer picks from the caller's
list. Codec mismatch → `488 Not Acceptable`.

**Early media** — a `183 Session Progress` with SDP lets the caller
hear ringback tones *before* the call is answered. Fancy feature,
worth knowing it exists.

---

## Part 4 — RTP: the actual voice packets

**RTP** (Real-time Transport Protocol) carries audio. It's UDP — fast,
no guarantees. Each packet has a small header:

```
[ver][payload type][seq num][timestamp][SSRC][audio bytes...]
```

- **Payload type** — which codec this packet uses (0=PCMU, 8=PCMA,
  101=telephone-event for DTMF).
- **Sequence number** — lets the receiver reorder lost packets.
- **Timestamp** — lets the receiver play them in the right order and
  jitter-buffer them.
- **SSRC** — identifies the stream (so you can have multiple audio
  sources on one connection, e.g., mixed conference audio).

**RTCP** is RTP's little brother — occasional control packets reporting
quality stats (packet loss, jitter). You won't touch it for a while.

**RTP port ranges** — every call needs its own UDP port pair. That's
why FreeSWITCH publishes `16384-16484` — ~120 concurrent calls max in
our lab. Real systems configure thousands.

### DTMF: two ways to send keypresses

This trips people up — there are TWO ways a "keypress" travels:

1. **RFC 4733 / telephone-event** — DTMF sent as special RTP packets
   (payload type 101 in our setup). Clean, unambiguous, what every
   modern softphone and our `test_call.py` uses.
2. **In-band audio** — the actual beep frequencies (697Hz + 1209Hz for
   "1") played into the audio stream, like old modems. FreeSWITCH can
   detect these too (`mod_spandsp` does the detection), but it's less
   reliable.

When debugging "my keypresses don't work," first check which method
the endpoint is using — `RECV DTMF` in the FS log confirms reception
either way.

---

## Part 5 — NAT, the eternal enemy

**NAT** (Network Address Translation) is why half of VoIP is hard.
Your phone on home Wi-Fi has a *private* IP (192.168.x.x) that the
internet can't route to. The router rewrites it to a public IP for
outbound traffic — but inbound packets don't know where to go.

For web browsing, NAT works because your browser *initiates* every
connection. For phone calls, **both sides send packets to each other**
— RTP is bidirectional from the start, so NAT breaks it.

The fixes you'll hear about:

- **STUN** — "what's my public IP?" (Session Traversal Utilities)
- **ICE** — the framework that tries multiple connection paths and
  picks the working one (used heavily in WebRTC)
- **TURN** — a relay server that forwards media when direct
  connection is impossible (last resort, adds latency)
- **ALG / SIP-aware firewalls** — routers that "helpfully" rewrite SIP
  packets (often badly — a common source of one-way audio)

In our lab, docker's port publishing *is* our NAT traversal: RTP
packets to `127.0.0.1:16400` get forwarded into the container. The
`ext-rtp-ip` / `local-network-acl` settings exist because FreeSWITCH
needs to know which IP to *advertise* in SDP so the phone sends media
to a reachable address.

**One-way audio** (you hear them, they can't hear you) is THE classic
NAT symptom — almost always an SDP/routing issue, not a codec issue.

---

## Part 6 — FreeSWITCH concepts (the application server)

### The core objects

- **Session** — one call leg's state. Everything happens inside a
  session.
- **Channel** — the technical object representing one endpoint of a
  call (`sofia/internal/1001@ivr.lab`). Has variables, state, UUID.
- **UUID** — every channel gets a unique ID. All logging is tagged
  with it — that's how you trace one call.
- **Leg** — one side of a call. A bridged call has two legs (A-leg =
  caller, B-leg = callee).

### Dialplan execution model

When a call arrives:

1. sofia (the SIP module) receives the INVITE.
2. It looks up the dialed number in the **dialplan** (XML).
3. The matching **extension**'s **actions** execute in order —
   each action is an **application** (`answer`, `playback`, `lua`,
   `bridge`, `hangup`...).
4. When actions finish or `hangup` runs, the call ends.

Extensions can **transfer** control (`transfer` app → different
extension), **bridge** to another endpoint (`bridge` → connect two
calls), or hand off entirely to a script (`lua` → the script owns the
call until it hangs up).

### Channel variables — the call's scratchpad

Every call carries hundreds of variables: `caller_id_number`,
`destination_number`, `sip_*`, `record_*`, plus whatever your script
sets (`answer_q1` in our IVR). They're the primary way information
flows through a call. You read them with `session:getVariable()` in
Lua or `${var}` in dialplan XML.

### Event Socket (ESL)

Port 8021 in our setup. A TCP protocol where external programs can:

- send commands into FreeSWITCH (`originate`, `uuid_kill`, `playback`)
- subscribe to **events** — every call state change fires an event
  (call answered, DTMF received, hangup cause...)

This is how real systems build "middleware" — a Node/Python app that
listens to call events and controls calls programmatically. Our
`test_call.py` doesn't use ESL (it's a SIP endpoint), but
`debo_backend`'s IVR app does — that's the production pattern.

### The hangup causes you'll see

`NORMAL_CLEARING` = clean hangup. `ORIGINATOR_CANCEL` = caller gave
up. `NO_ANSWER` = rang out. `USER_BUSY` = busy. `CALL_REJECTED` =
declined. `DESTINATION_OUT_OF_ORDER` = dead number. Reading hangup
causes in logs tells you *why* calls die.

---

## Part 7 — IVR patterns beyond ours

Our `ivr_qa.lua` is the simplest possible IVR. Real ones add:

- **Directed call flow (DCF)** — questions change based on previous
  answers (a tree, not a list). Just nested `if`/`else` in Lua.
- **ASR (Automatic Speech Recognition)** — caller *speaks* answers
  instead of pressing keys. FreeSWITCH has `mod_pocketsphinx` for
  offline speech recognition, or plug in cloud ASR (Google/AWS/Azure)
  via ESL.
- **TTS (Text-to-Speech)** — generate prompts from text instead of
  recordings. `mod_tts_*` modules or external services.
- **Call recording** — `record` application saves the call to a file.
  One XML line.
- **Voicemail** — `record` + `email`/`curl` to send the recording
  somewhere.
- **Conferencing** — `conference` application puts multiple callers in
  one room.
- **Queues** — `callcenter`/`fifo` applications hold callers and
  distribute to agents (the contact-center pattern).
- **Whisper/whisper-barge** — supervisor can talk to an agent without
  the customer hearing (conference features).
- **Time-based routing** — "press 1 during business hours, 2 after" —
  just `strftime` checks in Lua.
- **Caller-ID lookups** — query a database/API on `caller_id_number`
  to personalize the call ("Hi Abebe, thanks for calling back").

The pattern never changes: **gather input → decide → act → repeat.**

---

## Part 8 — Kamailio concepts (the proxy layer)

Kamailio is a full SIP server platform. In our lab it does two jobs;
in production it does ten:

- **Registrar** — we use this (`save("location")`).
- **Proxy** — we use this (`t_relay()`).
- **Load balancer** — distribute calls across many FreeSWITCH/media
  servers (`dispatcher` module).
- **NAT traversal** — `rtpengine` module relays media for NATted
  endpoints (the "proper" fix for the NAT problem above).
- **Fraud prevention** — rate limits, blocked caller patterns
  (`htable`, `permissions` modules).
- **Least-cost routing** — pick the cheapest trunk per call
  (`drouting`/`carrierroute` modules).
- **SIP security** — TLS termination, digest auth, IP allowlists.
- **Topology hiding** — internal servers never exposed to the internet.
- **Accounting/CDR** — who called whom, when, how long (`acc` module).
- **Health checks** — `dispatcher` pings backends, removes dead ones.

Our 50-line config is the "hello world" of this world. Real
`kamailio.cfg` files are thousands of lines — but they grow from
exactly what we wrote.

---

## Part 9 — Industry concepts worth knowing

- **SIP trunking** — buying minutes from a carrier (Twilio, local
  providers) instead of owning phone lines. How almost everyone
  connects to the PSTN today.
- **DID (Direct Inward Dialing)** — a real phone number that routes
  into your system. "Our IVR number."
- **Toll fraud** — the scariest word in telephony: attackers hijack
  your SIP trunk to make expensive international calls on your dime.
  This is why production systems have ACLs, strong passwords, and
  spend limits. (Our lab is wide open — fine for learning, NEVER
  exposed to the internet.)
- **STIR/SHAKEN** — the framework carriers use to verify caller ID
  isn't spoofed. Increasingly mandatory in the US; coming everywhere.
- **E911** — emergency calling rules; VoIP providers must support it.
- **Call quality metrics** — MOS (Mean Opinion Score, 1–5), jitter,
  packet loss, RTT. What "the call sounds bad" actually means.
- **WebRTC** — voice/video in browsers; the modern direction (Google
  Meet, WhatsApp calls run on it). FreeSWITCH supports it via
  `mod_verto`.
- **UCaaS / CCaaS** — Unified/Contact-Center-as-a-Service — the
  business products built on all this (RingCentral, Twilio Flex,
  etc.). What companies actually buy.

---

## Part 10 — The mental models that make experts

1. **Signaling and media are separate problems.** Solve them
   separately; most bugs live at their boundary (SDP, NAT).
2. **Everything is a transaction/dialog.** SIP is all request →
   response pairs; learn to read any SIP trace as a conversation.
3. **State lives in variables.** Channel variables are FreeSWITCH's
   memory; ESL events are the outside world's window into calls.
4. **Config is code.** Dialplan XML, Lua scripts, kamailio.cfg — all
   of it is programming, just in different languages.
5. **Logs tell the truth.** When confused: `freeswitch.log` +
   Wireshark + `fs_cli` will always show you what actually happened.
   Form the habit of reading them *before* theorizing.
6. **Latency is the enemy.** Every design choice in real-time
   communication trades quality for speed. When something feels laggy,
   think packets and timing first.

---

## Where each concept lives in this repo

| Concept | See it in action in |
|---|---|
| SIP proxying | `kamailio/kamailio.cfg` (`$ru` rewrite + `t_relay`) |
| SIP registration | `save("location")` + `usrloc` db_mode 0 |
| Dialplan/extensions | `freeswitch/conf/dialplan/default/default.xml` |
| IVR loop | `freeswitch/conf/scripts/ivr_qa.lua` |
| SDP/codec negotiation | `sip_profiles/internal.xml` codec prefs; `test_call.py` SDP offer |
| DTMF (RFC 4733) | `test_call.py` `dtmf_event()` — 10 packets per keypress |
| RTP/NAT handling | `ext-rtp-ip`, `local-network-acl`, `apply-nat-acl` in profile |
| Channel variables | `answer_q1` etc. — set by `play_and_get_digits`, read by `getVariable` |
| ESL | port 8021 published in compose; `event_socket.conf.xml` |
| Sound resolution | `sound_prefix` var + `ivr/` mount |
