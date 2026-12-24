# PREREQUISITES — The Concepts You Must Know First

**Who this is for:** your team, before touching genz-ivr or any of
the learning resources.

**The promise:** every concept below is explained like you're five —
real-world analogy first, technical detail second. If you can read
this page and nod at each section, you're ready to build the IVR.
Total reading time: ~45 minutes. Each section ends with a 2-minute
"check yourself" so you know you actually got it.

---

## The big idea first

A phone call over the internet is just **computers sending each other
messages**. Two kinds of messages:

- **"Let's talk" messages** — tiny, must-arrive, text-based.
  (SIP — you'll learn it in the course)
- **"Here is my voice" messages** — thousands of tiny audio packets
  per minute. (RTP — also later)

Everything in this document is about the *plumbing those messages
travel through*. You don't need to understand phones yet — you need
to understand **networks**, because every telephony concept is just
a network concept wearing a costume.

---

## 1. IP addresses — the street address of a computer

Every device on a network has an **IP address** — a unique label like
`192.168.1.50` or `8.8.8.8`. When your computer sends data to another
computer, it needs to know *which* computer — that's the IP address.

**Analogy:** it's the postal address. Without it, your letter has
nowhere to go.

**Two flavors you'll meet constantly:**

- **IPv4** — the classic format, four numbers 0–255 separated by dots
  (`192.168.1.50`). We're still on it everywhere in telephony.
- **IPv6** — the newer, longer format. Exists, works, you can mostly
  ignore it for now.

**Check yourself:** what's your computer's IP? Run `ip addr` (Linux)
or `ipconfig` (Windows). Find a number like `192.168.x.x` — that's
your machine's address on your local network.

---

## 2. Ports — which "door" on that address

One computer runs many programs at once. The IP address says *which
computer*; the **port** says *which program on that computer*.

**Analogy:** an office building has one street address but many
door numbers. Port `5060` might be FreeSWITCH's SIP door; port
`8021` might be its remote-control door; port `80` is usually a web
server's door.

- Ports are numbers from 1 to 65535.
- Well-known ones: `80` = HTTP, `443` = HTTPS, `22` = SSH,
  `5060` = SIP (you'll see this constantly), `5061` = SIP over TLS.
- **Two programs can't listen on the same port** on the same IP —
  that's why our lab runs Kamailio on `5060` and FreeSWITCH on
  `5080`, not both on `5060`.

**The telephony cheat-sheet you'll memorize:**

| Port | What lives there |
|---|---|
| `5060` | SIP signaling (UDP or TCP) |
| `5061` | SIP over TLS (encrypted) |
| `5080` | FreeSWITCH's SIP (our lab uses this to avoid clashing with Kamailio) |
| `8021` | FreeSWITCH ESL — remote control channel |
| `16384–16484` | RTP audio — the actual voice packets |

**Check yourself:** run `docker ps` on our lab. Notice each container
publishes ports like `5060:5060` — left side is your laptop's door,
right side is the container's door. That's port mapping.

---

## 3. TCP vs UDP — reliable mail vs shouting across a room

The internet delivers data using two main protocols. The difference
matters enormously for phones.

**TCP — the careful mail service.**
Before sending, the two sides "shake hands" and agree on a
connection. Every packet is numbered; if one gets lost, it's
re-requested automatically. If packets arrive out of order, TCP
reassembles them. Delivery is guaranteed and ordered — or the
connection fails.

**Analogy:** registered mail with tracking. Slow to start, but you
*know* it arrived intact.

- Used for: web pages (HTTP/HTTPS), file downloads, SSH, databases.
- Cost: handshake delay + overhead per packet.

**UDP — shouting across a room.**
No handshake. No numbering. No retransmission. You just fire
packets at an address and hope they arrive. If one is lost — too
bad, move on. If they arrive out of order — the receiver deals with
it.

**Analogy:** shouting across a room. Instant, cheap, and if someone
misses a word they just guess from context.

- Used for: DNS lookups, video calls, games, **and all of VoIP media (RTP)**.
- Why VoIP uses it: a retransmitted audio packet arriving 2 seconds
  late is *worse* than a dropped one — you'd hear an echo of yourself.
  Better a tiny glitch than delayed audio.

**SIP can ride either** — our lab uses UDP for speed, production
systems often use TCP/TLS for reliability.

**Check yourself:** why would a dropped RTP packet be better than a
retransmitted one? (Because late audio is more distracting than a
20-millisecond silence.) If that clicked, you understand UDP's role
in VoIP.

---

## 4. Client vs server — who asks, who answers

Almost every networked system has two roles:

- **Client** — the one who *starts* the conversation. Your browser,
  your softphone app, `curl`, `test_call.py`.
- **Server** — the one who *listens* and responds. FreeSWITCH,
  Kamailio, a web API, a database.

**Analogy:** client = you calling a restaurant; server = the
restaurant answering the phone.

**Important:** a program can be *both* at different times. Your
FreeSWITCH acts as a server (listening for calls) but also as a
client (it sends RTP packets to the caller's IP, it can originate
outbound calls, it can POST to your backend).

**Check yourself:** in `python3 scripts/test_call.py 8000`, which
program is the client and which is the server? (test_call.py is the
client — it *starts* the call. FreeSWITCH/Kamailio are servers —
they *answer* it.)

---

## 5. NAT — the thing that breaks everything (and why)

**NAT = Network Address Translation.** The reason your laptop has
`192.168.x.x` instead of a public address.

**The problem it solves:** there are ~4 billion IPv4 addresses but
billions of devices. So your home/office router gives every device
a *private* address (`192.168.x.x`, `10.x.x.x`, `172.16.x.x`), and
the router keeps one *public* address. When your laptop talks to the
internet, the router rewrites the packet's source address to the
public one — and remembers to rewrite replies back.

**Analogy:** a hotel. Every guest room has an internal number (204,
305…), but the hotel has one street address and one phone number.
When a package arrives for "room 305," the front desk knows who it
belongs to. NAT is that front desk.

**Why it's the #1 VoIP headache:**

A phone call has *two* conversations (SIP signaling + RTP media) and
they carry *IP addresses inside the messages*:

1. Your softphone (private IP `192.168.1.50`) sends SIP to
   FreeSWITCH saying "send my audio to `192.168.1.50:40000`" — but
   FreeSWITCH can't reach that private address! It's meaningless
   outside your network.
2. The SDP part of the SIP message advertises where RTP should go —
   same problem.

**The fixes you'll see in configs:**

- **STUN** — "what's my public IP?" server that tells the client
  its external address so it can advertise the right one.
- **NAT helpers / SIP ALG** — router features that rewrite SIP/RTP
  packets in flight (often buggy — sometimes you *disable* them).
- **FreeSWITCH `ext-rtp-ip` + `ext-sip-ip`** — "advertise THIS public
  IP in the messages instead of my private one." Our lab does this.
- **ICE/TURN** — WebRTC-era protocols that probe the best path and
  can relay media through a server when direct fails.
- **`local-network-acl=loopback` trick** — our lab's sneaky fix: tell
  FreeSWITCH "the docker network is NOT local," so it treats packets
  as coming from outside and applies its NAT-handling logic. This is
  why one-way audio bugs happen — it's the single most common
  VoIP support call ever.

**Check yourself:** explain in one sentence why a softphone inside
NAT can't just tell FreeSWITCH "send audio to 192.168.1.50."
(That address only exists inside your private network — the internet
can't route to it.) If you can say that, you understand 80% of
VoIP deployment pain.

---

## 6. DNS — the phone book of the internet

**DNS translates names to addresses.** `google.com` → `142.250.x.x`.
You type names; computers need numbers; DNS is the translator.

**Analogy:** DNS is the phone book / contacts app of the internet.

**Telephony twist:** SIP servers find each other through special DNS
records too — **SRV records** like `_sip._udp.example.com` tell a
client "try these servers, these ports." That's how a softphone
configured with just a domain name discovers where the SIP server
lives. (Our lab skips this — everything is `localhost`/container
names — but production systems use it constantly.)

**Check yourself:** `dig sip.example.com` or `nslookup` — try it.
DNS is how `kamailio` (the docker-compose *service name*) resolves to
FreeSWITCH's container IP inside the docker network — Docker runs
its own mini-DNS for container names.

---

## 7. XML — the config language of FreeSWITCH

FreeSWITCH's entire configuration is **XML files** — the same
angle-bracket format as HTML:

```xml
<extension name="ivr">
  <condition field="destination_number" expression="^8000$">
    <action application="answer"/>
  </condition>
</extension>
```

Read it like English: *"An extension named 'ivr' — when the dialed
number matches `^8000$`, run the `answer` application."*

You don't need to *write* XML yet — you need to *read* it. Every
config file in `freeswitch/conf/` is XML. When the tutorial says
"edit the dialplan," it's editing XML.

**The one pattern to recognize:** `<tag attribute="value">content</tag>`
— same as HTML. Self-closing `<tag/>` = empty element. Nested tags =
a tree.

**Check yourself:** open `freeswitch/conf/dialplan/default/default.xml`
in the repo. Find the extension for `^8000$`. Can you point at the
three pieces: name, condition, action? If yes, XML won't slow you
down.

---

## 8. Regex — pattern matching for dialed numbers

**Regex = regular expressions** — a mini-language for "does this
string match this pattern?"

In FreeSWITCH, every routing decision is a regex:

| Pattern | Matches |
|---|---|
| `^8000$` | exactly "8000" — nothing before or after |
| `^8\d{3}$` | "8" followed by exactly 3 digits (8000–8999) |
| `^1[0-9]{3}$` | "1" + exactly 3 digits |
| `\d+` | one or more digits, any length |
| `^\+251\d+$` | Ethiopian numbers starting +251 |

**Analogy:** regex is Ctrl+F's smarter cousin — instead of finding
literal text, it finds text matching a *shape*.

You need maybe 5 patterns total for this whole course. Don't try to
master regex — learn these few and look up the rest when needed.

**Practice (2 min):** go to https://regexone.com — do the first
two lessons. That's enough for now.

---

## 9. The Linux command line — your daily driver

You won't administer servers, but you'll live in the terminal:

| Command | What it does | When you'll use it |
|---|---|---|
| `ls` | list files | everywhere |
| `cd <dir>` | change directory | everywhere |
| `cat <file>` | print file contents | reading configs, CSV results |
| `tail -f <file>` | print last lines, follow live | watching `freeswitch.log` |
| `grep <pattern> <file>` | find lines matching pattern | hunting errors in logs |
| `docker ps` | list running containers | is the stack up? |
| `docker logs <name>` | container's output | Kamailio/FS logs |
| `docker exec -it <name> bash` | shell inside container | `fs_cli`, reloadxml |
| `docker compose up -d` | start the stack | daily |
| `docker compose down` | stop it | daily |
| `docker compose logs -f` | all logs, live | debugging |

**Analogy:** the terminal is the control room. Docker commands are
the buttons; `tail -f` on a log is the security-camera feed.

**Check yourself:** run `docker ps` in the genz-ivr directory. If
you see `genz-freeswitch` and `genz-kamailio` listed as "Up," you
already did prerequisite #9's most important command.

---

## 10. Basic programming — just enough Lua

Our IVR is written in **Lua** — a tiny, fast scripting language
chosen because it embeds cleanly inside FreeSWITCH. You don't need
a Lua course; you need these five ideas:

```lua
local name = "farmer"          -- a variable (a labeled box)
if name == "farmer" then       -- a decision
  print("hello")               -- do this
end
for i = 1, 3 do                -- a loop (repeat 3 times)
  print(i)
end
answers = {}                   -- a table (Lua's array + dictionary)
answers.q1 = "5"               -- store a value
print(answers.q1)              -- get it back: "5"
```

That's genuinely 90% of what our `ivr_qa.lua` uses, plus function
calls like `session:answer()`. If you've written Python, JavaScript,
or even Excel formulas — you can read Lua.

**Check yourself:** open `freeswitch/conf/scripts/ivr_qa.lua`. Can
you find the loop, the `if session:ready()`, and the table writes?
If the shape feels familiar, you're done with prerequisites.

---

## The one-sentence summary of everything above

> Computers talk by sending addressed packets (IP + port) over
either careful mail (TCP) or shouting (UDP), through a hotel
front-desk that rewrites addresses (NAT), look each other up in a
phone book (DNS), are configured in a markup language (XML), are
routed by pattern-matching (regex), are controlled from a command
line, and the logic is written in a small language (Lua).

**If that sentence made sense, you're ready.** Go do
[TUTORIAL.md](TUTORIAL.md) — build the thing — then
[LEARNING-RESOURCES.md](LEARNING-RESOURCES.md) Part B will fill any
remaining gaps at whatever pace you need.
