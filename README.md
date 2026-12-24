# genz-ivr — Q&A IVR on FreeSWITCH + Kamailio

> **Learning resource:** this repo doubles as a hands-on tutorial for
> the team. If you've never heard of SIP, RTP, IVR, FreeSWITCH, or
> Kamailio — start with **[TUTORIAL.md](TUTORIAL.md)**. It explains
> every concept from zero and walks through building this exact system
> step by step. Then follow **[LEARNING-RESOURCES.md](LEARNING-RESOURCES.md)**
> for a staged roadmap of what to learn next and where to learn it.
> Building the real product? See **[AGRIX-IVR.md](AGRIX-IVR.md)** —
> how this lab evolves into the speech-based AgriX farmer-support IVR.
> **[PREREQUISITES.md](PREREQUISITES.md)** teaches the must-know
> basics (IP, ports, TCP/UDP, NAT, XML, regex, terminal, Lua) in plain
> English before you start. **[CONCEPTS.md](CONCEPTS.md)** is the
> plain-English telephony encyclopedia, and **[RESOURCES.md](RESOURCES.md)**
> is a curated list of the best external courses, docs, videos, and
> forums. Everything else in this README is just the cheat-sheet.

A working phone-based survey system: a caller dials `8000`, answers 3
questions with their keypad, and responses land in `data/responses.csv`.

```
softphone ──SIP──> genz-kamailio :5060 ──SIP──> genz-freeswitch :5080
                     (registrar +         (dialplan -> Lua script
                      proxy)               -> prompts + DTMF collection)
```

**📖 For learning: read [TUTORIAL.md](TUTORIAL.md) first.** It's a
ground-up guide that explains SIP, RTP, IVR, FreeSWITCH, and Kamailio
from zero, then walks through building this exact system.

## Quick start

```bash
docker compose up -d --build     # first build takes a few minutes
npm install                      # one-time: installs tsx (test script runner)
npm run test:call -- 8000       # fake softphone: full survey, no hardware
cat data/responses.csv           # -> 1001,1,1,1234
```

### Real softphone

Point Zoiper / Linphone / MicroSIP at `127.0.0.1:5060` (UDP, any
username/password) and dial `8000`. For a phone on another LAN device,
set `FS_EXT_IP=<your LAN IP>` in `.env` first.

## Layout

| Path | What |
|---|---|
| `kamailio/kamailio.cfg` | SIP registrar + proxy → `freeswitch:5080` |
| `freeswitch/conf/dialplan/` | Extensions: `8000` IVR · `9999` echo · `100` tone |
| `freeswitch/conf/scripts/ivr_qa.lua` | The 3-question survey logic |
| `freeswitch/conf/sip_profiles/internal.xml` | FS SIP endpoint (port 5080, codecs, ACLs) |
| `sounds/` | Prompt `.wav`s (mounted into FS) |
| `scripts/gen-sounds.sh` | Regenerate placeholder prompts (ffmpeg flite) |
| `scripts/test_call.ts` | TypeScript SIP phone for hardware-free testing |
| `data/` | `responses.csv` output |

## Daily commands

```bash
docker compose up -d --build   # start
docker compose down            # stop
docker compose logs -f         # live logs
docker exec -it genz-freeswitch fs_cli   # FS remote CLI
docker exec genz-freeswitch fs_cli -x "reloadxml"   # reload after edits
```
