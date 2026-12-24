FROM debian:bookworm-slim

# Kamailio is packaged in Debian. kamailio-extra-modules pulls in
# registrar/usrloc/etc. if the base package doesn't include them.
RUN apt-get update \
 && apt-get install -y --no-install-recommends kamailio \
 && rm -rf /var/lib/apt/lists/*

COPY kamailio.cfg /etc/kamailio/kamailio.cfg

EXPOSE 5060/udp 5060/tcp

# -DD = do not daemonize (stay in foreground for docker logs),
# -E  = log to stderr.
CMD ["kamailio", "-f", "/etc/kamailio/kamailio.cfg", "-m", "64", "-M", "16", "-DD", "-E"]
