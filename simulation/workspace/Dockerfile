FROM node:22-bookworm-slim@sha256:c3de60bf2f9dd0ac6370e6117950ff62d6e339527e7472301c9c78a017978392
RUN apt-get update && apt-get install -y --no-install-recommends chromium xvfb openbox xdotool ffmpeg fonts-liberation ca-certificates tini python3 python3-pil tesseract-ocr tesseract-ocr-eng && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/workspace
COPY desktop.mjs world.mjs visible.mjs recording-format.mjs ./
COPY privacy/ ./privacy/
USER 1000:1000
ENV HOME=/home/node DISPLAY=:99
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "desktop.mjs"]
