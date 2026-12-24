#!/bin/sh
set -e

EXT_IP="${FS_EXT_IP:-127.0.0.1}"

export ENVIRONMENT=${ENVIRONMENT:-development}
export INTERNAL_SIP_IP=${INTERNAL_SIP_IP:-0.0.0.0}
export INTERNAL_RTP_IP=${INTERNAL_RTP_IP:-${INTERNAL_SIP_IP}}
export EXTERNAL_RTP_IP=${EXTERNAL_RTP_IP:-$EXT_IP}
export EXTERNAL_SIP_IP=${EXTERNAL_SIP_IP:-$EXT_IP}
export SIP_DOMAIN=${SIP_DOMAIN:-ivr.lab}
export SIP_PORT=${SIP_PORT:-5080}
export RTP_START_PORT=${RTP_START_PORT:-16384}
export RTP_END_PORT=${RTP_END_PORT:-16484}
export ESL_HOST=${ESL_HOST:-0.0.0.0}
export ESL_PORT=${ESL_PORT:-8021}
export ESL_PASSWORD=${ESL_PASSWORD:-ClueCon}
export FS_LOG_LEVEL=${FS_LOG_LEVEL:-info}

mkdir -p /var/log/freeswitch /data

echo "genz-ivr FreeSWITCH: sip=$EXTERNAL_SIP_IP:$SIP_PORT rtp=$EXTERNAL_RTP_IP domain=$SIP_DOMAIN"

exec freeswitch -nonat -nf -c
