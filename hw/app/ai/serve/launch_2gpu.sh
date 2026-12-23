#!/usr/bin/env bash
# SiteGate - เปิด/ปิด process ของโมเดลบน 2 GPU และ NGINX (รันบนเครื่องที่เช่า)
#
#   export AI_API_KEY=...                       # openssl rand -hex 32 · พิมพ์ใน shell ไม่เขียนลง repository
#   ./launch_2gpu.sh start c3 trained           # c1 | c2 | c3 · trained | baseline
#   ./launch_2gpu.sh start-gpu1                 # เปิดกลุ่ม GPU 1 กลับหลังทดสอบ Failover (NGINX ไม่ถูกแตะ)
#   ./launch_2gpu.sh status | stop
#
# พอร์ตที่เปิดอ่านจากบล็อก upstream ของไฟล์ nginx ที่ใช้ จึงไม่มีทางไม่ตรงกัน
# อยากเปลี่ยนจำนวน process ต่อ GPU ให้แก้ nginx.conf ที่เดียว (จำนวนเท่ากันทั้ง 2 ใบ)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HW="${HW_HOME:-$HOME/hw}"
RUN="$HW/run"
RESULTS="$HW/results"
PY="${PYTHON:-python3}"
DEVICE="${SERVE_DEVICE:-0}"                     # cpu ใช้ซ้อมเท่านั้น
export MAX_WAIT_MS="${MAX_WAIT_MS:-5}" CUDA_DEVICE_ORDER=PCI_BUS_ID OMP_NUM_THREADS="${OMP_NUM_THREADS:-2}"

die() { echo "[launch] $*" >&2; exit 1; }
PROBE='{"mime":"image/png","image_b64":"iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAHUlEQVQIHXXBAQEAAABAIP6ftkDJkCFDhgwZMmQEBEwACfa7dAUAAAAASUVORK5CYII="}'   # ภาพดำ 8x8
ports_of() { sed -nE 's/^[[:space:]]*server 127\.0\.0\.1:(8[12]0[1-4])[ ;].*/\1/p' "$1"; }

serve_pid() {                                   # pid ของพอร์ตนี้ ถ้ายังเป็น serve.py จริง
  local pid
  pid="$(cat "$RUN/serve_$1.pid" 2>/dev/null)" || return 1
  { tr '\0' ' ' < "/proc/$pid/cmdline"; } 2>/dev/null | grep -q "serve.py --port $1 " || return 1
  echo "$pid"
}

stop_all() {
  local port pid
  for port in 810{1..4} 820{1..4}; do if pid="$(serve_pid "$port")"; then kill "$pid" 2>/dev/null || true; fi; done
  for port in 810{1..4} 820{1..4}; do
    for _ in $(seq 50); do serve_pid "$port" > /dev/null || break; sleep 0.2; done
    if pid="$(serve_pid "$port")"; then kill -9 "$pid" || true; sleep 0.5; fi
    rm -f "$RUN/serve_$port.pid"
  done
}

start_ports() {                                 # <weights> <max_batch> <พอร์ต...>
  local weights="$1" max_batch="$2" port pid
  shift 2
  for port in "$@"; do
    serve_pid "$port" > /dev/null && die "พอร์ต $port เปิดอยู่แล้ว"
    CUDA_VISIBLE_DEVICES=$((port / 100 - 81)) nohup "$PY" "$HERE/serve.py" --port "$port" --weights "$weights" \
      --config "$RESULTS/train/train-config.json" --max-batch "$max_batch" --device "$DEVICE" \
      >> "$RUN/serve_$port.log" 2>&1 < /dev/null &
    echo $! > "$RUN/serve_$port.pid"
  done
  for port in "$@"; do                          # พอร์ตเปิดหลังโหลดและอุ่นโมเดลเสร็จแล้วเท่านั้น
    for _ in $(seq 360); do
      if curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$port/v1/health" 2>/dev/null; then
        # ส่งภาพจริง 1 ครั้งตรงเข้า process (ไม่ผ่าน NGINX จึงไม่ปนในล็อก) เพราะ health ผ่านไม่ได้แปลว่าตรวจภาพได้
        curl -fsS -m 30 -o /dev/null -H 'Content-Type: application/json' -d "$PROBE" "http://127.0.0.1:$port/v1/detect" \
          || die "พอร์ต $port ตรวจภาพทดสอบไม่สำเร็จ · ดู $RUN/serve_$port.log"
        continue 2
      fi
      pid="$(serve_pid "$port")" || { tail -n 20 "$RUN/serve_$port.log" >&2; die "process ของพอร์ต $port ตาย"; }
      sleep 0.5
    done
    die "พอร์ต $port ไม่พร้อมใน 180 วินาที · ดู $RUN/serve_$port.log"
  done
}

stop_nginx() {
  local pid
  pid="$(cat "$RUN/nginx.pid" 2>/dev/null)" || return 0
  kill -QUIT "$pid" 2>/dev/null || return 0
  for _ in $(seq 50); do kill -0 "$pid" 2>/dev/null || return 0; sleep 0.2; done
  die "NGINX (pid $pid) ไม่ยอมปิด"
}

start_nginx() {                                 # <ไฟล์ nginx> · ล็อกเขียนต่อไฟล์เดิมเสมอ
  local used
  used="$RESULTS/serving/$(basename "$1")"
  [[ "${AI_API_KEY:-}" =~ ^[0-9a-f]{32,}$ ]] || die "AI_API_KEY ต้องเป็นฐาน 16 ตัวเล็ก >= 32 ตัว (openssl rand -hex 32)"
  (umask 077; printf '"Bearer %s" 1;\n' "$AI_API_KEY" > "$RUN/sitegate_key.map")
  sed "s#/root/hw/#$HW/#g" "$1" > "$used.tmp"   # บนเครื่องเช่า HW=/root/hw ไฟล์จึงเหมือนต้นฉบับทุกไบต์
  cmp -s "$used.tmp" "$used" && rm "$used.tmp" || mv "$used.tmp" "$used"
  nginx -t -q -c "$used" || die "ไฟล์ $used ผิด"
  stop_nginx
  nginx -c "$used"
}

config_of() { case "$1" in c1) echo nginx_c1.conf ;; c2) echo nginx_c2.conf ;; c3) echo nginx.conf ;; *) die "ต้องเป็น c1 c2 หรือ c3" ;; esac; }
weights_of() { case "$1" in trained) echo best.pt ;; baseline) echo baseline.pt ;; *) die "ต้องเป็น trained หรือ baseline" ;; esac; }

mkdir -p "$RUN" "$RESULTS/serving"
case "${1:-}" in
  start)
    mode="${2:-c3}" model="${3:-trained}"
    conf="$HERE/$(config_of "$mode")" weights="$RESULTS/train/weights/$(weights_of "$model")"
    batch="${MAX_BATCH:-32}"
    if [ "$mode" = c1 ]; then batch=1; elif [ "$batch" -lt 2 ]; then die "$mode ต้องเปิด micro-batching (MAX_BATCH >= 2)"; fi
    mapfile -t ports < <(ports_of "$conf")
    [ "$(printf '%s\n' "${ports[@]}" | grep -c '^81')" -gt 0 ] || die "ไม่พบพอร์ตใน $conf"
    stop_all
    start_ports "$weights" "$batch" "${ports[@]}"
    start_nginx "$conf"
    printf '%s %s %s\n' "$mode" "$weights" "$batch" > "$RUN/serving"
    echo "[launch] $mode · $model · MAX_BATCH=$batch · MAX_WAIT_MS=$MAX_WAIT_MS · พอร์ต ${ports[*]} · NGINX 8080"
    ;;
  start-gpu1)
    read -r mode weights batch < "$RUN/serving" || die "ยังไม่เคย start"
    mapfile -t ports < <(ports_of "$HERE/$(config_of "$mode")" | grep '^82')
    start_ports "$weights" "$batch" "${ports[@]}"
    echo "[launch] กลุ่ม GPU 1 กลับมาแล้ว: ${ports[*]}"
    ;;
  status)
    for port in 810{1..4} 820{1..4}; do
      if serve_pid "$port" > /dev/null; then curl -sS -m 2 "http://127.0.0.1:$port/v1/health" || true; echo; fi
    done
    ;;
  stop) stop_all; stop_nginx; echo "[launch] ปิดทั้งหมดแล้ว" ;;
  *) die "ใช้: $0 start <c1|c2|c3> <trained|baseline> | start-gpu1 | status | stop" ;;
esac
