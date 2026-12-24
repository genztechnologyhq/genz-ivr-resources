# Building AgriX IVR — Speech-Based Farmer Support on FreeSWITCH

**What this doc is:** a build guide for the AgriX system described in
the product brief — a *menu-free, speech-driven* IVR where farmers just
*talk* instead of pressing keys. Written for the same audience as
`TUTORIAL.md`: engineers who finished (or are working through) the
genz-ivr lab.

**The one-line difference from what we built:** our lab IVR collects
*keypresses* (`play_and_get_digits`). AgriX collects *voice* — the
farmer speaks a question, the system records it, sends it to a human
expert, and delivers the answer later by SMS or callback. No menus, no
DTMF, no smartphone required.

---

## Part 0 — How AgriX differs from genz-ivr (concept map)

| genz-ivr (what we built) | AgriX (what we're building) |
|---|---|
| Caller presses digits (DTMF) | Caller *speaks* — no keypad at all |
| System asks fixed questions | System asks *one* open question: "tell us your problem" |
| Answers → CSV row | Voice recording → backend → expert workflow |
| Answer is immediate (next prompt) | Answer is **asynchronous** — human expert replies later |
| Reply channel = the same call | Reply channel = SMS or a *follow-up call* |
| Language = whatever the prompt audio is | Language = part of the workflow (Oromo/Amharic/English) |

Everything else is the same skeleton: **Kamailio → FreeSWITCH →
script/backend → response.**

### The core loop, AgriX edition

```
call arrives → answer → play welcome prompt (in their language)
→ RECORD the farmer's spoken question → hang up politely
→ [async] backend stores audio + caller ID + language
→ [async] agronomist reviews, writes answer, approves
→ [async] SMS or callback delivers the answer
```

Notice what's *not* there: no digit collection, no menus, no
real-time branching during the call. The call is short — maybe 60–90
seconds. All the intelligence happens *after* the call, in the backend.

---

## Part 1 — The architecture, layer by layer

```
 Farmer's phone (any mobile, no smartphone needed)
        │  PSTN/mobile network
        ▼
   SIP Trunk / SIM gateway          ← connects real phone numbers to VoIP
        │
        ▼
   Kamailio (:5060)                  ← registrar + edge proxy (same as lab)
        │
        ▼
   FreeSWITCH (:5080)                ← answers, plays prompts, records audio
        │         │
        │         └──► /data/recordings/*.wav   (mounted volume)
        │                    │
        │                    ▼  (or HTTP POST directly)
        │              AgriX backend API
        │              ├── stores recording + metadata (caller, lang, time)
        │              ├── expert assignment + review queue
        │              ├── approval workflow
        │              └── delivery: SMS gateway / outbound call queue
        │
        ▼
   ESL / webhooks                   ← optional: live call events to backend
```

### Layer-by-layer: what each piece does and which lab file it maps to

| AgriX layer | Lab equivalent | What changes |
|---|---|---|
| Telephony (calls in/out) | `kamailio/` + `freeswitch/` containers | Same — but production needs a real SIP trunk and a public IP |
| Call control (answer, prompt, record, hangup) | `ivr_qa.lua` | **Different script** — `record` instead of `play_and_get_digits` |
| Language prompts | `sounds/*.wav` | Multiple language sets + language selection logic |
| Question storage | `data/responses.csv` | Real backend API (recording file + metadata) |
| Expert system | — (new) | Backend app: queue, assignment, approval |
| Delivery (SMS/callback) | — (new) | SMS provider API + FreeSWITCH `originate` for callbacks |

---

## Part 2 — The FreeSWITCH side: `agrix_ivr.lua`

This is the heart of it. Compared to `ivr_qa.lua`, it's *simpler* —
there's no digit-collection logic at all.

### The flow inside one call

```lua
-- agrix_ivr.lua — farmer calls, speaks, hangs up. ~40 lines.

session:answer()
session:sleep(500)

-- 1. Pick the language. (See Part 3 — for now, default Amharic.)
local lang = "am"   -- "am" | "om" | "en"
local dir  = "agrix/" .. lang .. "/"

-- 2. Welcome prompt: "tell us your question after the tone"
session:streamFile(dir .. "welcome.wav")

-- 3. RECORD the farmer's question.
--    silence_thresh + silence_hits = "they stopped talking" detection.
--    max_len caps the recording so callers can't ramble forever.
session:execute("record", "${uuid}.wav " ..
    "60 " ..              -- max seconds
    "#" ..                -- don't wait for DTMF terminator
    "silence_stream://2000 " ..  -- 2s of silence = end of speech
    "silence_hits=3 " ..
    "silence_thresh=200 " ..
    "trim_silence=true")

-- 4. Thank them and hang up — answer comes LATER, not now.
if session:ready() then
  session:streamFile(dir .. "thankyou.wav")
end
session:hangup()
```

### The `record` application — the star of this doc

This is the one new FreeSWITCH application AgriX needs. Its arguments:

```
record <filename> <max_seconds> <terminators> <file_to_play_on_*>
```

The useful knobs for us:

- **`silence_stream://2000`** — plays silence while listening; combined
  with `silence_hits=3` + `silence_thresh=200`, the recorder decides
  "the farmer finished speaking" after ~2–3 seconds of quiet. **This
  is how you detect end-of-speech without any keypad.**
- **`trim_silence=true`** — chops leading/trailing silence from the
  file so the expert doesn't listen to dead air.
- **`max_seconds`** — hard cap. A farmer talking for 10 minutes gets
  cut off; 60s is plenty for "my maize leaves are yellow."

The result: `recordings/<uuid>.wav` — one audio file per call, named
by the call's unique ID (so it can never collide).

### Alternative: `session:recordFile()`

mod_lua also has a typed version:

```lua
session:recordFile("/data/recordings/" .. uuid .. ".wav", 60, "#")
```

Same idea, Lua-native. Either works — `execute("record", ...)` keeps
parity with the dialplan app like we did for `play_and_get_digits`.

### The dialplan entry — one new extension

```xml
<extension name="agrix_ivr_3000">
  <condition field="destination_number" expression="^3000$">
    <action application="lua" data="agrix_ivr.lua"/>
  </condition>
</extension>
```

`3000` (or whatever real number) → the farmer flow. Keep `8000` for
the keypad survey — you now have *both* IVR styles in one system,
which is a great teaching comparison.

### What the farmer actually experiences

```
[ring] → [answer] → "Welcome to AgriX. Please tell us your
agricultural question after the tone. You can speak in Afaan Oromo,
Amharic, or English." → [beep] → farmer talks → [3s silence] →
"Thank you. An expert will review your question and we'll get back
to you soon." → [hangup]
```

Total call time: ~30–90 seconds. No buttons pressed. Works on a
$15 feature phone.

---

## Part 3 — Language handling: the tricky-but-simple part

The product needs Afaan Oromo, Amharic, and English. Three sub-problems:

### 3a. Prompt audio per language

Just directories:

```
sounds/agrix/
├── en/welcome.wav, thankyou.wav
├── am/welcome.wav, thankyou.wav
└── om/welcome.wav, thankyou.wav
```

Record each prompt in each language. The system plays the right file —
**TTS is optional**; real human recordings in each language will sound
far better and are what you'd ship.

### 3b. How does the system know the farmer's language?

Three options, simplest first:

1. **Caller ID / registration lookup** — if the farmer registered
   their language in a previous interaction (or the backend knows
   them), look it up by `caller_id_number` and pick the prompt set.
   *This is what the product brief means by "preferred language."*
2. **Ask once, remember** — first call plays a trilingual prompt
   ("for Afaan Oromo press... " — wait, no DTMF!). Alternative: play
   all three welcome prompts back-to-back in sequence and let the
   farmer just start speaking in whichever language they choose; the
   *recording itself* carries the language. Store the detected/known
   language as metadata.
3. **ASR-based detection** — run speech recognition on the recording
   and auto-detect the language (Amharic/Oromo/English are quite
   distinct acoustically). More moving parts; do this later.

**Recommended v1:** store language as metadata on the recording.
The expert sees "this question is in Afaan Oromo" and answers
accordingly — the farmer doesn't need the *system* to know the
language during the call at all, only the expert does.

### 3c. Answering back in the right language

The expert writes the answer; the delivery layer (SMS text or TTS for
callback) uses the stored language. SMS in Afaan Oromo/Amharic is just
Unicode text — trivial. Callback answers would need TTS per language
or a recorded template — later problem.

---

## Part 4 — Getting the recording to the backend

Two ways, pick one:

### Option A — HTTP POST (recommended for learning)

After `record` finishes, the Lua script POSTs the file + metadata:

```lua
session:execute("curl", "http://agrix-backend:3000/api/questions " ..
    "-H 'Content-Type: application/json' " ..
    "--data-binary '{\"caller\":\"" .. caller ..
    "\",\"lang\":\"" .. lang .. "\",\"file\":\"" .. fname .. "\"}'")
```

Or use `mod_curl`'s API directly from Lua for a cleaner call. The
backend then fetches the audio file (shared volume, or the POST
includes it base64'd).

### Option B — shared volume + webhook notification

Simpler still: recordings land in `./data/recordings/` (already a
mounted volume — drop a backend container on the same volume and it
sees the files instantly). Lua just POSTs a small JSON "new question"
event; backend picks up the file.

```
genz-ivr/data/recordings/  ──shared──►  agrix-backend container
```

This mirrors exactly how `responses.csv` works in the lab — file on a
shared volume — just with a real API consumer instead of a human
reading a CSV.

---

## Part 5 — The backend side (what the team builds next)

The telephony part is honestly the *easy* 20%. The product is the
backend workflow:

```
POST /api/questions          ← receives recording + metadata
  └── stores audio file, creates Question row (status: NEW)

GET  /api/experts/queue      ← agronomist's dashboard pulls NEW questions
POST /api/questions/:id/answer   ← expert submits answer text
POST /api/questions/:id/approve  ← supervisor approves (workflow step)

Delivery worker (cron/queue):
  for each APPROVED answer:
    if farmer prefers SMS → send via SMS gateway API
    if farmer prefers callback → originate outbound call via FreeSWITCH
```

### The callback mechanism (the clever bit)

"Follow-up phone call" = FreeSWITCH *originating* a call:

```
originate sofia/gateway/sip-trunk/+2519XXXXXXXX &playback(agrix/am/answer_123.wav)
```

FreeSWITCH calls the farmer, plays the expert's answer (pre-recorded
TTS or a template), hangs up. This is the `originate` ESL/API command
— the same family as our `test_call.py` INVITE but server-initiated.

### SMS

Any SMS gateway API (Africa's Talking, Twilio, local Ethiopian
providers) — one HTTPS POST per message. Store the farmer's phone
number as `caller_id_number` from the SIP From/PAI headers.

---

## Part 6 — Production gaps between lab and AgriX (be honest about these)

The lab proves the *pattern*; production needs all of these:

| Gap | Lab state | AgriX needs |
|---|---|---|
| Real phone numbers | `127.0.0.1:5060`, python fake phone | SIP trunk from a carrier (global or Ethiopian provider) + real DID |
| Reachability | localhost only | Public IP / cloud VM, TLS on SIP (port 5061), firewall rules |
| Recording storage | local `./data` volume | durable storage (S3/object store) + backup |
| Concurrency | 1 call at a time tested | RTP port range sized for peak (hundreds of farmers) |
| Auth/security | `auth-calls false`, wide open | digest auth, ACLs, toll-fraud protection — a public SIP port is a magnet |
| Language prompts | English TTS placeholders | recorded prompts in Afaan Oromo, Amharic, English |
| End-of-speech | silence detection (good enough v1) | optional: VAD/ASR-based endpointing later |
| Answer delivery | CSV | SMS API + outbound `originate` + delivery tracking |
| Expert workflow | doesn't exist | the actual product — queue, assignment, approval, SLA |
| Monitoring | `freeswitch.log` | ESL events → metrics: calls/day, avg recording length, drop-off |
| Compliance | n/a | call-recording consent laws, data privacy for farmer data |

---

## Part 7 — Suggested build order (sprints)

**Sprint 1 — the call itself (telephony only)**
- [ ] Add `agrix_ivr.lua` + `^3000$` extension to this repo
- [ ] Record `welcome.wav`/`thankyou.wav` placeholders (English first)
- [ ] `test_call.py`-style test or softphone → verify `.wav` lands in
      `data/recordings/`
- *Done when:* a test call produces a clean voice recording file.

**Sprint 2 — metadata + backend skeleton**
- [ ] Lua POSTs `{caller, lang, filename, duration}` to a stub API
- [ ] Tiny backend (Express/FastAPI — whatever the team uses) stores
      the row + serves the audio file
- [ ] Simple admin page lists questions

**Sprint 3 — expert workflow**
- [ ] Answer submission + approval states
- [ ] SMS delivery via a gateway API (test with sandbox)

**Sprint 4 — callback delivery**
- [ ] `originate` flow: approved answer → outbound call → TTS/recorded
      answer playback → hangup

**Sprint 5 — languages + polish**
- [ ] Record real prompts in Afaan Oromo + Amharic + English
- [ ] Language metadata through the whole pipeline
- [ ] ESL event logging → basic dashboard

**Sprint 6 — production hardening**
- [ ] SIP trunk, TLS, real ACLs, RTP port sizing, recording storage,
      monitoring, consent/compliance review

---

## Part 8 — The one-paragraph version (for stakeholders)

> A farmer dials a normal phone number from any mobile phone — no
> smartphone, no app, no internet, no buttons. FreeSWITCH answers in
> their language, records their spoken question, and hangs up. The
> recording lands in our backend where an agronomist reviews it and
> approves an answer. The farmer gets the answer by SMS or a callback
> call. The telephony is a commodity (FreeSWITCH + Kamailio, both open
> source); the product is the expert workflow and the trust that a
> real agronomist answered.

---

## Key FreeSWITCH applications for this build

| App | Used for |
|---|---|
| `answer` | pick up the call |
| `playback` / `streamFile` | play welcome/thankyou prompts |
| `record` | **capture the farmer's spoken question** (+ silence detection) |
| `hangup` | end the call |
| `originate` (via ESL/API) | **callback delivery** — FS calls the farmer back |
| `say` / `mod_tts` | optional: speak text answers on callbacks |
| `curl` / Lua HTTP | push recordings/metadata to backend |
| `play_and_get_digits` | NOT used — that's the keypad-IVR pattern (genz-ivr) |

## Reading list (in order)

1. `TUTORIAL.md` — if you haven't built genz-ivr yet, do that first
2. `CONCEPTS.md` §7 — IVR patterns beyond keypad menus
3. This file, Parts 2–4 — the AgriX call flow
4. freeswitch.org docs → `record` application + `mod_lua` session API
5. Your backend framework's file-upload docs (recordings arrive as files)
