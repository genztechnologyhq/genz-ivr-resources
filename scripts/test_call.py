#!/usr/bin/env python3
"""
test_call.py — a tiny SIP phone in Python.

Calls the IVR through Kamailio (127.0.0.1:5060), answers the 3
questions by sending RFC2833 DTMF RTP events, and prints what the
server did. No softphone needed — this IS the softphone.

Run:  python3 scripts/test_call.py            # dial 8000 via Kamailio
      python3 scripts/test_call.py 9999       # echo test
      python3 scripts/test_call.py 8000 --direct   # skip Kamailio, hit FS:5080
"""
import re
import socket
import struct
import sys
import time

KAMAILIO = ("127.0.0.1", 5060)
FREESWITCH = ("127.0.0.1", 5080)
DOMAIN = "ivr.lab"
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
EXT = ARGS[0] if ARGS else "8000"
DIRECT = "--direct" in sys.argv

LOCAL_IP = "127.0.0.1"
LOCAL_RTP = 40000
SSRC = 0x12345678

sip = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
sip.bind((LOCAL_IP, 0))
sip.settimeout(0.5)

# ONE rtp socket for the whole call: FreeSWITCH latches onto the
# first source address it sees, so all DTMF must come from the same
# port. Bound to LOCAL_RTP so it doubles as our audio port.
rtp_tx = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
rtp_tx.bind((LOCAL_IP, LOCAL_RTP))

fs_rtp = None       # (ip, port, telephone-event payload type)
fs_contact = None
seq_box = [1]


def sdp_offer():
    return (
        "v=0\r\n"
        f"o=- 1 1 IN IP4 {LOCAL_IP}\r\n"
        "s=-\r\n"
        f"c=IN IP4 {LOCAL_IP}\r\n"
        "t=0 0\r\n"
        f"m=audio {LOCAL_RTP} RTP/AVP 0 101\r\n"
        "a=rtpmap:0 PCMU/8000\r\n"
        "a=rtpmap:101 telephone-event/8000\r\n"
        "a=fmtp:101 0-15\r\n"
    )


def invite():
    sdp = sdp_offer()
    msg = (
        f"INVITE sip:{EXT}@{DOMAIN} SIP/2.0\r\n"
        f"Via: SIP/2.0/UDP {LOCAL_IP}:{sip.getsockname()[1]};branch=z9hG4bK-inv1;rport\r\n"
        f"From: <sip:1001@{DOMAIN}>;tag=fromtag1\r\n"
        f"To: <sip:{EXT}@{DOMAIN}>\r\n"
        f"Call-ID: testcall-{int(time.time())}@{DOMAIN}\r\n"
        "CSeq: 1 INVITE\r\n"
        "Max-Forwards: 70\r\n"
        f"Contact: <sip:1001@{LOCAL_IP}:{sip.getsockname()[1]}>\r\n"
        "User-Agent: py-ivr-test/1.0\r\n"
        "Content-Type: application/sdp\r\n"
        f"Content-Length: {len(sdp)}\r\n\r\n" + sdp
    )
    target = FREESWITCH if DIRECT else KAMAILIO
    print(f"-> INVITE {EXT} via {'FS-direct' if DIRECT else 'Kamailio'} {target}")
    sip.sendto(msg.encode(), target)


def parse_sdp_answer(body):
    m = re.search(r"c=IN IP4 ([\d.]+)", body)
    ip = m.group(1) if m else LOCAL_IP
    m = re.search(r"m=audio (\d+)", body)
    port = int(m.group(1)) if m else 0
    te_pt = None
    for line in body.splitlines():
        if "telephone-event" in line and line.startswith("a=rtpmap"):
            te_pt = int(line.split(":")[1].split()[0])
    return ip, port, te_pt


def wait_for_200():
    global fs_rtp, fs_contact
    deadline = time.time() + 10
    while time.time() < deadline:
        try:
            data, _ = sip.recvfrom(65535)
        except socket.timeout:
            continue
        text = data.decode(errors="replace")
        first = text.split("\r\n", 1)[0]
        print("<-", first)
        if first.startswith("SIP/2.0 200"):
            head, _, body = text.partition("\r\n\r\n")
            m = re.search(r"Contact:\s*<([^>]+)>", head)
            fs_contact = m.group(1) if m else None
            fs_rtp = parse_sdp_answer(body)
            return head
        if first.startswith("SIP/2.0") and any(
                c in first for c in ("486", "480", "404", "403", "488", "500", "503")):
            print("Call failed:", first)
            sys.exit(1)
    print("Timed out waiting for 200 OK")
    sys.exit(1)


def ack(head):
    to_tag = re.search(r"To:.*?tag=([^\r;>]+)", head).group(1)
    callid = re.search(r"Call-ID:\s*([^\r]+)", head).group(1).strip()
    cseq = re.search(r"CSeq:\s*(\d+) INVITE", head).group(1)
    contact_host = re.search(r"@([\d.]+:\d+)", fs_contact or "").group(1)
    msg = (
        f"ACK sip:{EXT}@{contact_host} SIP/2.0\r\n"
        f"Via: SIP/2.0/UDP {LOCAL_IP}:{sip.getsockname()[1]};branch=z9hG4bK-ack1;rport\r\n"
        f"From: <sip:1001@{DOMAIN}>;tag=fromtag1\r\n"
        f"To: <sip:{EXT}@{DOMAIN}>;tag={to_tag}\r\n"
        f"Call-ID: {callid}\r\n"
        f"CSeq: {cseq} ACK\r\n"
        "Max-Forwards: 70\r\n"
        f"Contact: <sip:1001@{LOCAL_IP}:{sip.getsockname()[1]}>\r\n"
        "Content-Length: 0\r\n\r\n"
    )
    print(f"-> ACK to {contact_host}")
    sip.sendto(msg.encode(), (contact_host.split(":")[0], int(contact_host.split(":")[1])))


# ---------- RTP / DTMF ----------

def dtmf_event(digit, pt):
    """Send one RFC4733 telephone-event (~200ms) from rtp_tx."""
    codes = {**{str(d): d for d in range(10)}, "*": 10, "#": 11}
    ev = codes[digit]
    ip, port, _ = fs_rtp
    # FS may advertise a docker IP the host can't reach; the
    # published port range forwards to it anyway.
    ip = LOCAL_IP
    ts = int(time.time() * 8000)
    for i in range(10):
        dur = 160 * (i + 1)                    # 20ms per packet @8kHz
        vol_byte = (0x80 if i == 9 else 0x00) | 10   # E bit on last pkt
        payload = struct.pack("!BBH", ev, vol_byte, dur)
        pkt = struct.pack("!BBHII", 0x80, pt, seq_box[0] & 0xFFFF,
                          (ts + i * 160) & 0xFFFFFFFF, SSRC) + payload
        rtp_tx.sendto(pkt, (ip, port))
        seq_box[0] += 1
        time.sleep(0.02)


def drain_sip(seconds):
    sip.settimeout(0.5)
    end = time.time() + seconds
    while time.time() < end:
        try:
            data, _ = sip.recvfrom(65535)
            print("<-", data.decode(errors="replace").split("\r\n", 1)[0])
        except socket.timeout:
            pass


def main():
    invite()
    head = wait_for_200()
    ack(head)
    time.sleep(1)

    ip, port, te_pt = fs_rtp
    print(f"RTP: FS at {ip}:{port}, telephone-event pt={te_pt}")

    if EXT == "8000":
        # Waits are timed to land inside each question's listen
        # window (prompt length + margin). q1.wav~6.9s q2.wav~4.8s q3.wav~3.9s
        plan = [
            (8.0,  "1"),        # Q1 rating
            (14.5, "1"),        # Q2 yes/no
            (20.5, "1234"),     # Q3 4-digit code
        ]
        t0 = time.time()
        for at, ans in plan:
            delay = at - (time.time() - t0)
            if delay > 0:
                print(f"   sleeping {delay:.1f}s until t={at}s")
                time.sleep(delay)
            for d in ans:
                dtmf_event(d, te_pt or 101)
                time.sleep(0.35)
        print("   answers sent; waiting for wrap-up...")
        drain_sip(15)
    else:
        print("   (non-IVR extension; listening)")
        drain_sip(10)

    print("done.")


if __name__ == "__main__":
    main()
