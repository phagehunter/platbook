#!/bin/zsh
# Download one large file in parallel byte ranges, resuming any part already on disk, then join and
# check it. Safe to run again after an interruption.
# Usage: scripts/fetch/ranged-download.sh <url> <output file> [parts=16] [connections=6]
# Uses a public DNS-over-HTTPS lookup because this Mac's DNS server does not answer for some USDA hosts.
url=$1; out=$2; parts=${3:-16}; conns=${4:-6}
[ -f "$out" ] && gzip -t "$out" 2>/dev/null && { echo "already complete: $out"; exit 0; }
size=$(curl --doh-url https://1.1.1.1/dns-query -sI -m 60 "$url" | awk 'tolower($1)=="content-length:" {print $2}' | tr -d '\r')
[ -n "$size" ] || { echo "could not read file size"; exit 1; }
chunk=$(( (size + parts - 1) / parts ))
echo "size $size bytes, $parts parts of about $chunk, $conns at a time"
fetch_part() {
  local i=$1 start=$(( $1 * chunk )) end=$(( $1 * chunk + chunk - 1 )) f="$out.part$(printf %02d $1)"
  [ $end -ge $size ] && end=$(( size - 1 ))
  local want=$(( end - start + 1 ))
  for try in 1 2 3 4 5 6 7 8 9 10 11 12; do
    local have=0; [ -f "$f" ] && have=$(stat -f %z "$f")
    [ $have -ge $want ] && return 0
    curl --doh-url https://1.1.1.1/dns-query -s -m 1200 -r "$(( start + have ))-$end" "$url" >> "$f"
    sleep 2
  done
  return 1
}
running=0
for i in $(seq 0 $((parts - 1))); do
  fetch_part $i &
  running=$(( running + 1 ))
  if [ $running -ge $conns ]; then wait -n 2>/dev/null || wait; running=$(( running - 1 )); fi
done
wait
for i in $(seq 0 $((parts - 1))); do cat "$out.part$(printf %02d $i)"; done > "$out"
got=$(stat -f %z "$out")
[ "$got" = "$size" ] || { echo "size mismatch: got $got, expected $size"; exit 1; }
gzip -t "$out" && echo "ok: $out ($got bytes, gzip test passed)" && rm -f "$out".part*
