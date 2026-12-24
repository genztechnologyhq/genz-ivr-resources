FROM ghcr.io/snapwre/ivr-freeswitch:latest

# Drop our minimal FreeSWITCH config over /etc/freeswitch.
COPY conf/ /etc/freeswitch/

# Prompts generated on the host (see scripts/gen-sounds.sh) land here:
# /usr/share/freeswitch/sounds/ivr/*.wav  ->  playback("ivr/q1.wav")
RUN mkdir -p /usr/share/freeswitch/sounds/ivr /var/log/freeswitch /data

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Defaults: softphone on THIS machine talks to 127.0.0.1.
# If your softphone is on your phone / another PC, set
# FS_EXT_IP=<your LAN IP> in docker-compose or .env.
ENV FS_EXT_IP=127.0.0.1 \
    SIP_DOMAIN=ivr.lab \
    INTERNAL_SIP_IP=0.0.0.0 \
    INTERNAL_RTP_IP=0.0.0.0 \
    SIP_PORT=5080 \
    RTP_START_PORT=16384 \
    RTP_END_PORT=16484 \
    ESL_HOST=0.0.0.0 \
    ESL_PORT=8021 \
    ESL_PASSWORD=ClueCon \
    FS_LOG_LEVEL=info

ENTRYPOINT ["/entrypoint.sh"]
