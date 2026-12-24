#!/usr/bin/env node
/**
 * test_call.ts — a tiny SIP phone in TypeScript.
 *
 * Calls the IVR through Kamailio (127.0.0.1:5060), answers the 3
 * questions by sending RFC2833 DTMF RTP events, and prints what the
 * server did. No softphone needed — this IS the softphone.
 *
 * Run:  npm run test:call              # dial 8000 via Kamailio
 *       npm run test:call -- 9999      # echo test
 *       npm run test:call -- 8000 --direct   # skip Kamailio, hit FS:5080
 */
import dgram from "node:dgram";

const KAMAILIO = { address: "127.0.0.1", port: 5060 };
const FREESWITCH = { address: "127.0.0.1", port: 5080 };
const DOMAIN = "ivr.lab";

const args = process.argv.slice(2);
const EXT = args.find((a) => !a.startsWith("--")) ?? "8000";
const DIRECT = args.includes("--direct");

const LOCAL_IP = "127.0.0.1";
const LOCAL_RTP = 40000;
const SSRC = 0x12345678;

const sip = dgram.createSocket("udp4");
sip.bind(0, LOCAL_IP);

// ONE rtp socket for the whole call: FreeSWITCH latches onto the
// first source address it sees, so all DTMF must come from the same
// port. Bound to LOCAL_RTP so it doubles as our audio port.
const rtpTx = dgram.createSocket("udp4");
rtpTx.bind(LOCAL_RTP, LOCAL_IP);

let sipPort = 0;

interface FSRtp {
  ip: string;
  port: number;
  tePt: number | null;
}
let fsRtp: FSRtp | null = null;
let fsContact: string | null = null;
let rtpSeq = 1;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function sdpOffer(): string {
  return (
    "v=0\r\n" +
    `o=- 1 1 IN IP4 ${LOCAL_IP}\r\n` +
    "s=-\r\n" +
    `c=IN IP4 ${LOCAL_IP}\r\n` +
    "t=0 0\r\n" +
    `m=audio ${LOCAL_RTP} RTP/AVP 0 101\r\n` +
    "a=rtpmap:0 PCMU/8000\r\n" +
    "a=rtpmap:101 telephone-event/8000\r\n" +
    "a=fmtp:101 0-15\r\n"
  );
}

function invite(): void {
  const sdp = sdpOffer();
  const msg =
    `INVITE sip:${EXT}@${DOMAIN} SIP/2.0\r\n` +
    `Via: SIP/2.0/UDP ${LOCAL_IP}:${sipPort};branch=z9hG4bK-inv1;rport\r\n` +
    `From: <sip:1001@${DOMAIN}>;tag=fromtag1\r\n` +
    `To: <sip:${EXT}@${DOMAIN}>\r\n` +
    `Call-ID: testcall-${Date.now()}@${DOMAIN}\r\n` +
    "CSeq: 1 INVITE\r\n" +
    "Max-Forwards: 70\r\n" +
    `Contact: <sip:1001@${LOCAL_IP}:${sipPort}>\r\n` +
    "User-Agent: ts-ivr-test/1.0\r\n" +
    "Content-Type: application/sdp\r\n" +
    `Content-Length: ${Buffer.byteLength(sdp)}\r\n\r\n` +
    sdp;
  const target = DIRECT ? FREESWITCH : KAMAILIO;
  console.log(`-> INVITE ${EXT} via ${DIRECT ? "FS-direct" : "Kamailio"} ${target.address}:${target.port}`);
  sip.send(msg, target.port, target.address);
}

function parseSdpAnswer(body: string): FSRtp {
  const ipMatch = /c=IN IP4 ([\d.]+)/.exec(body);
  const portMatch = /m=audio (\d+)/.exec(body);
  let tePt: number | null = null;
  for (const line of body.split(/\r?\n/)) {
    if (line.startsWith("a=rtpmap") && line.includes("telephone-event")) {
      tePt = parseInt(line.split(":")[1].split(/\s+/)[0], 10);
    }
  }
  return { ip: ipMatch?.[1] ?? LOCAL_IP, port: portMatch ? parseInt(portMatch[1], 10) : 0, tePt };
}

async function waitFor200(): Promise<string> {
  const deadline = Date.now() + 10_000;
  return new Promise((resolve, reject) => {
    const onMsg = (msg: Buffer): void => {
      const text = msg.toString("utf8");
      const first = text.split("\r\n", 1)[0];
      console.log("<-", first);
      if (first.startsWith("SIP/2.0 200")) {
        const [head, body = ""] = text.split("\r\n\r\n");
        fsContact = /Contact:\s*<([^>]+)>/.exec(head)?.[1] ?? null;
        fsRtp = parseSdpAnswer(body);
        sip.off("message", onMsg);
        resolve(head);
        return;
      }
      if (first.startsWith("SIP/2.0") && /\b(486|480|404|403|488|500|503)\b/.test(first)) {
        console.log("Call failed:", first);
        process.exit(1);
      }
      if (Date.now() > deadline) {
        console.log("Timed out waiting for 200 OK");
        process.exit(1);
      }
    };
    sip.on("message", onMsg);
  });
}

function ack(head: string): void {
  const toTag = /To:.*?tag=([^\r;>]+)/.exec(head)?.[1];
  const callId = /Call-ID:\s*([^\r]+)/.exec(head)?.[1].trim();
  const cseq = /(\d+) INVITE/.exec(head)?.[1];
  const contactHost = fsContact ? /@([\d.]+:\d+)/.exec(fsContact)?.[1] : undefined;
  if (!toTag || !callId || !cseq || !contactHost) {
    console.log("Could not parse 200 OK for ACK");
    process.exit(1);
  }
  const msg =
    `ACK sip:${EXT}@${contactHost} SIP/2.0\r\n` +
    `Via: SIP/2.0/UDP ${LOCAL_IP}:${sipPort};branch=z9hG4bK-ack1;rport\r\n` +
    `From: <sip:1001@${DOMAIN}>;tag=fromtag1\r\n` +
    `To: <sip:${EXT}@${DOMAIN}>;tag=${toTag}\r\n` +
    `Call-ID: ${callId}\r\n` +
    `CSeq: ${cseq} ACK\r\n` +
    "Max-Forwards: 70\r\n" +
    `Contact: <sip:1001@${LOCAL_IP}:${sipPort}>\r\n` +
    "Content-Length: 0\r\n\r\n";
  const [host, portStr] = contactHost.split(":");
  console.log(`-> ACK to ${contactHost}`);
  sip.send(msg, parseInt(portStr, 10), host);
}

// ---------- RTP / DTMF ----------

const DTMF_CODES: Record<string, number> = {
  ...Object.fromEntries("0123456789".split("").map((d, i) => [d, i])),
  "*": 10,
  "#": 11,
};

/** Send one RFC4733 telephone-event (~200ms) from rtpTx. */
function dtmfEvent(digit: string, pt: number): void {
  const ev = DTMF_CODES[digit];
  if (fsRtp === null) return;
  // FS may advertise a docker IP the host can't reach; the
  // published port range forwards to it anyway.
  const { ip, port } = { ip: LOCAL_IP, port: fsRtp.port };
  const ts = Math.floor(Date.now() * 8); // 8kHz clock, ~ms*8 approximation
  for (let i = 0; i < 10; i++) {
    const dur = 160 * (i + 1); // 20ms per packet @8kHz
    const volByte = (i === 9 ? 0x80 : 0x00) | 10; // E bit on last pkt
    const payload = Buffer.alloc(4);
    payload.writeUInt8(ev, 0);
    payload.writeUInt8(volByte, 1);
    payload.writeUInt16BE(dur, 2);
    const hdr = Buffer.alloc(12);
    hdr.writeUInt8(0x80, 0); // V=2
    hdr.writeUInt8(pt, 1);   // payload type
    hdr.writeUInt16BE(rtpSeq & 0xffff, 2);
    hdr.writeUInt32BE((ts + i * 160) >>> 0, 4);
    hdr.writeUInt32BE(SSRC, 8);
    rtpSeq += 1;
    rtpTx.send(Buffer.concat([hdr, payload]), port, ip);
  }
}

async function drainSip(seconds: number): Promise<void> {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    let onMsg: ((m: Buffer) => void) | null = null;
    const msg = await Promise.race([
      new Promise<Buffer | null>((r) => {
        onMsg = (m: Buffer): void => {
          sip.off("message", onMsg as (m: Buffer) => void);
          r(m);
        };
        sip.once("message", onMsg);
      }),
      sleep(500).then(() => {
        if (onMsg) sip.off("message", onMsg);
        return null;
      }),
    ]);
    if (msg) console.log("<-", msg.toString("utf8").split("\r\n", 1)[0]);
  }
}

async function main(): Promise<void> {
  // Wait for UDP bind so sipPort is known before building the INVITE.
  await new Promise<void>((resolve) => sip.once("listening", resolve));
  sipPort = (sip.address() as { port: number }).port;

  invite();
  const head = await waitFor200();
  ack(head);
  await sleep(1000);

  if (fsRtp === null) {
    console.log("No SDP answer parsed");
    process.exit(1);
  }
  console.log(`RTP: FS at ${fsRtp.ip}:${fsRtp.port}, telephone-event pt=${fsRtp.tePt ?? 101}`);

  if (EXT === "8000") {
    // Waits are timed to land inside each question's listen
    // window (prompt length + margin). q1.wav~6.9s q2.wav~4.8s q3.wav~3.9s
    const plan: Array<[number, string]> = [
      [8.0, "1"],    // Q1 rating
      [14.5, "1"],   // Q2 yes/no
      [20.5, "1234"],// Q3 4-digit code
    ];
    const t0 = Date.now();
    for (const [at, ans] of plan) {
      const delay = at - (Date.now() - t0) / 1000;
      if (delay > 0) {
        console.log(`   sleeping ${delay.toFixed(1)}s until t=${at}s`);
        await sleep(delay * 1000);
      }
      for (const d of ans) {
        dtmfEvent(d, fsRtp.tePt ?? 101);
        await sleep(350);
      }
    }
    console.log("   answers sent; waiting for wrap-up...");
    await drainSip(15);
  } else {
    console.log("   (non-IVR extension; listening)");
    await drainSip(10);
  }

  console.log("done.");
  sip.close();
  rtpTx.close();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
