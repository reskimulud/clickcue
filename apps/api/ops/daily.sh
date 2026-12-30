#!/bin/sh
# Run on the private operations host. curl config files are mounted secrets.
set -eu
umask 077
cd "$(dirname "$0")"
request() {
  curl -q --config "$1" --proto '=https' --max-time 180 --silent \
    --output /dev/null --write-out '%{http_code}' 2>/dev/null
}
case "${1:-}" in
  cleanup)
    status=$(request /run/secrets/clickcue-cleanup.curl)
    [ "$status" = 204 ] || exit 1
    ;;
  backup) sh ./snapshot.sh backup ;;
  *) exit 1 ;;
esac
# Independent missing-heartbeat alarms also catch a dead scheduler or failed job.
status=$(request "/run/secrets/clickcue-$1-ok.curl")
case "$status" in 2??) ;; *) exit 1 ;; esac
