# RESOURCES — Curated Links for the Team

**How to use this file:** every link below was picked because it's
free (or has a free tier), current, and actually teaches — not just
sells a course. Each entry says *what it's for* and *when to use it*.
Work through them in the order the stages suggest; bookmark the rest.

Legend: 🆓 completely free · 💰 free tier / paid certificate · 📖 docs/reference · 🎬 video · 🛠 hands-on lab

---

## 1. Start here — the absolute basics

| Resource | Type | Why |
|---|---|---|
| **SIP Mastery** — https://sip.nanthakumar.com/ 🆓🛠 | Interactive course | *The* best free SIP course that exists right now. Every concept is a clickable call-flow you step through message-by-message, with the RFC sentence behind it. Start here after TUTORIAL.md. |
| **"VoIP Explained: SIP & RTP Protocols for Beginners"** — https://www.youtube.com/watch?v=f5WwjWExZuU 🎬 | YouTube (14 min) | Gentle first watch. Watch it twice — once for the words, once for the diagrams. |
| **SIP Universe Free University** — https://cyphermonkeylabs.com/sip-universe-lab-free-university-mesmerizing/index.html 🆓🛠 | Interactive course | Colorful, gamified SIP course: rooms, quizzes, worked examples covering registration, routing, SDP, RTP/DTMF, NAT, TLS. Great second pass after SIP Mastery. |
| **RFC 3261 — SIP** — https://www.rfc-editor.org/rfc/rfc3261 📖 | The spec | Dry but definitive. Don't read it cover-to-cover; use it to check "what does the standard actually say about X?" |
| **RFC 3550 — RTP** — https://www.rfc-editor.org/rfc/rfc3550 📖 | The spec | Same deal — the packet format we decoded in CONCEPTS.md. |
| **RFC 4733 — DTMF** — https://www.rfc-editor.org/rfc/rfc4733 📖 | The spec | How touch-tones travel as RTP events. Short read. |
| **RFC 8866 — SDP** — https://www.rfc-editor.org/rfc/rfc8866 📖 | The spec | The offer/answer format. Short and readable — good first RFC. |

---

## 2. FreeSWITCH deep dives

| Resource | Type | Why |
|---|---|---|
| **FreeSWITCH Users Manual** — https://developer.signalwire.com/freeswitch/ 📖 | Official docs | The new official manual. "Getting Started" chapter mirrors what our lab does natively; "The XML Dialplan" chapter explains the rulebook formally. |
| **FreeSWITCH Explained (GitHub docs)** — https://github.com/signalwire/freeswitch-docs/tree/main/docs/FreeSWITCH-Explained 📖 | Official docs | "Introduction to Dialplan" distills the most complex part of FS into one page. |
| **VoIP School — FreeSWITCH Black Belt** — https://www.voip.school/ 💰 | Course | English version exists (also ES/PT). Traces SIP like a support engineer, then FS production: dialplan, trunks, Lua, contact center, WebRTC. Paid, but the free preview lessons are worth it. |
| **"Mastering FreeSWITCH" (Packt)** — ch. 10 "Advanced IVR with Lua" 💰 | Book chapter | The classic IVR-with-Lua chapter — menu flows, DTMF handling, real app structure. Preview on Packt. |
| **"Scripting FreeSWITCH Lua" (Packt)** — https://www.packtpub.com/en-us/learning/how-to-tutorials/scripting-freeswitch-lua 🆓 | Article | When dialplan XML gets too complex → scripts. Exactly the genz-ivr → agrix_ivr.lua progression. |
| **CelloIP — FreeSWITCH Lua Scripting Guide** — https://celloip.com/blog/freeswitch-lua-scripting-guide/ 🆓 | Blog | Modern (2026) practical Lua guide: session API, Dbh, real patterns. Good companion to official docs. |
| **ClueCon YouTube channel** — https://www.youtube.com/@cluecon 🎬 | Conference talks | FreeSWITCH's annual conference. Real engineers, real production stories. Watch talks *after* you know the basics — they're inspiring, not teaching. |
| **forum.signalwire.community** — https://forum.signalwire.community/ 🆓 | Forum | Where FS experts actually answer. Search before asking. |

---

## 3. Kamailio / SIP proxy

| Resource | Type | Why |
|---|---|---|
| **Kamailio Getting Started wiki** — https://www.kamailio.org/wiki/tutorials/getting-started/main 📖 | Official wiki | Written for newbies. Explains "Kamailio is a SIP router at its core" — the mental model our 50-line config uses. |
| **Learn SIP Through Kamailio (course repo)** — https://github.com/keithcroxford/kamailio-course 🆓 | GitHub + Udemy | Docker-based labs building a SIP proxy step by step — literally our kamailio service, expanded. The Udemy course is paid; the GitHub repo has the lab structure free. |
| **Kamailio Fundamentals (SIPmedic)** — https://sipmedic.com/tutorials/kamailio-fundamentals/ 🆓 | Tutorial | "Kamailio doesn't handle media — it's a traffic controller for signaling." Clean fundamentals walkthrough. |
| **"Kamailio Bytes" series (Nick vs Networking)** — https://nickvsnetworking.com/kamailio-bytes-stateless-sip-proxy/ 🆓 | Blog series | Deep but readable Kamailio internals — stateless vs stateful proxying, Via headers, `forward()`. Level up after basics. |
| **The SIP School** — https://www.thesipschool.com/ 💰 | Training + cert | The granddaddy SIP course (since 2000). SSCA certification is paid, but their free articles/blog are excellent SIP explainers. |

---

## 4. Packet analysis (the debugging superpower)

| Resource | Type | Why |
|---|---|---|
| **Wireshark official Learn** — https://www.wireshark.org/learn 🆓 | Official tutorials | First Capture, Basic Filters, Follow Streams — the exact skills for reading our test_call.pcap. |
| **golinuxcloud Wireshark course** — https://www.golinuxcloud.com/wireshark-tutorial/ 🆓 | Free course | 10 chapters, 43 lessons, ~8h — beginner to advanced, tested with Wireshark 4.x. The most complete free option. |
| **Europe Cyber-Safe — Packet Analysis** — https://training.cyber-safe.eu/academy/wireshark.html 🆓 | Free course | 8 hands-on lessons focused on *security-minded* capture — good ethics framing too. |
| **unixdroid Wireshark tutorial** — https://unixdroid.com/courses/wireshark-tutorial-basic-to-advanced 🆓 | Free course | Basic→advanced: filters, streams, stats, tshark, TLS decryption, spotting suspicious traffic. |
| **tcpdump man page / cheat sheets** — `man tcpdump` 📖 | Reference | For headless servers — capture on the docker host when Wireshark isn't handy. |

**Do this exercise:** capture `python3 scripts/test_call.py 8000` in
Wireshark (filter `sip or rtp`), then do it again with `--direct`.
Diff the two. That's a master's-level lesson in what a proxy does.

---

## 5. Programming skills the stack uses

| Resource | Type | Why |
|---|---|---|
| **Programming in Lua (PIL)** — https://www.lua.org/pil/ 🆓 | Free book | The official Lua book, first edition free online. Our IVR is ~60 lines of it. |
| **regexone.com** — https://regexone.com/ 🆓 | Interactive | Every dialplan `expression="^8000$"` is regex. 30 min, permanent skill. |
| **MDN XML tutorial** — https://developer.mozilla.org/en-US/docs/Web/XML 🆓 | Docs | FreeSWITCH config is all XML. |
| **linuxjourney.com** — https://linuxjourney.com/ 🆓 | Free course | Linux CLI survival — you'll live in `docker exec` and `tail -f`. |
| **Docker Get Started** — https://docs.docker.com/get-started/ 🆓 | Official | Images, containers, compose — the mental model for our whole stack. |
| **Play with Docker** — https://labs.play-with-docker.com/ 🆓 | Browser labs | Try docker commands risk-free in the browser before touching your machine. |
| **Node.js / Python ESL libs** — `modesl` (Node), `esl` (Python) 📖 | Libraries | When you're ready for the production pattern: external app controlling FS via Event Socket (port 8021). Search "FreeSWITCH ESL tutorial" for guides. |

---

## 6. YouTube channels worth subscribing

| Channel | What |
|---|---|
| **ClueCon** — https://www.youtube.com/@cluecon 🎬 | FreeSWITCH conference talks — production stories |
| **VoIP School** — https://www.youtube.com/@voipschool 🎬 | SIP/OpenSIPS crash courses, BlackBelt previews |
| **CodeLucky** — https://www.youtube.com/@codelucky 🎬 | Beginner VoIP/SIP explainers (the "VoIP Explained" video is here) |
| **NetworkChuck** — https://www.youtube.com/@NetworkChuck 🎬 | Networking basics that make SIP/RTP click (not telephony-specific but excellent) |
| **David Bombal** — https://www.youtube.com/@DavidBombal 🎬 | Wireshark + network fundamentals, very beginner-friendly |

---

## 7. Books (if your team reads)

| Book | Level | Why |
|---|---|---|
| **"FreeSWITCH 1.8" by Giacomo Vacca** | Intermediate | The classic FS book — dialplan, Lua, IVR chapters map directly to our repo |
| **"Mastering FreeSWITCH" (Packt)** | Intermediate→advanced | ch.10 "Advanced IVR with Lua" is the reference for serious IVR work |
| **"SIP Security" / VoIP security guides** | Advanced | Before any production exposure — toll fraud is real |
| **"Computer Networking: A Top-Down Approach"** | Foundations | The networking bible — worth it if Stage 0 feels shaky |

Most have free previews on Packt/Safari — read the IVR chapters first.

---

## 8. Communities & help

| Place | What |
|---|---|
| **forum.signalwire.community** 🆓 | Official FS forum — search before posting |
| **Kamailio discourse/community** 🆓 | kamailio.org community links |
| **r/VOIP, r/freeswitch** 🆓 | Reddit — smaller but real practitioners |
| **VoIP-Info wiki** — https://www.voip-info.org/ 📖 | Community wiki — encyclopedic VoIP reference, great for "what does X mean" |
| **SignalWire office hours** 🆓 | Free monthly live Q&A with FS experts (info.signalwire.com) |

---

## 9. The "if you only have time for 5 things" list

1. **TUTORIAL.md** (this repo) — build genz-ivr
2. **sip.nanthakumar.com** — the SIP course
3. **Wireshark your own test_call.py** — the packet exercise
4. **developer.signalwire.com/freeswitch** — official docs as reference
5. **LEARNING-RESOURCES.md Part E exercises** — break things on purpose

Everything else is bonus depth.
