#!/usr/bin/env bash
# SiteGate - ลำดับงานทั้งหมดบนเครื่องที่เช่า (ระยะ M และ C) · อ่าน RUNBOOK.md ก่อนใช้
#
#   export NONCE=... AI_API_KEY=... ROBOFLOW_API_KEY=...      # พิมพ์ใน shell เท่านั้น
#   ./run_all_remote.sh model      # setup -> train -> eval -> serve (หยุดรอขั้น C1 ผ่านเว็บ)
#   ./run_all_remote.sh bench      # load -> failover -> ตรวจ K7/K8
#
# รันทีละขั้นได้: install | data | train | eval | serve | load | failover | check
# ทุกขั้นหยุดทันทีเมื่อผิดพลาด และไม่ลบผลเดิม · แก้แล้วให้รันต่อจากขั้นที่ล้ม ไม่ต้องเริ่มใหม่
set -euo pipefail

AI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HW="$HOME/hw"
RESULTS="$HW/results"
export STUDENT_TAG=hw-40a-jfk4by
LAUNCH="$AI/serve/launch_2gpu.sh"

die() { echo "[run_all] $*" >&2; exit 1; }
say() { echo "[run_all] $(date -u +%FT%TZ) $*"; }
phase() { echo "$1" > "$HW/PHASE"; say "phase = $1"; }
need() { local v; for v in "$@"; do [ -n "${!v:-}" ] || die "ยังไม่ได้ export $v"; done; }

check_machine() {
  need NONCE
  [[ "$NONCE" =~ ^[a-z0-9]{12}$ && "$STUDENT_TAG" == *"-${NONCE:0:6}" ]] || die "NONCE ไม่ตรงกับป้ายเครื่อง $STUDENT_TAG"
  pgrep -f 'recorder\.py' > /dev/null || die "ยังไม่ได้เปิด recorder.py (RUNBOOK ข้อ 2) · หลักฐานก่อนเปิด recorder ใช้ไม่ได้"
  [ -f "$HW/hidden_eval/manifest.csv" ] || die "ไม่พบ $HW/hidden_eval/manifest.csv"
}

install() {
  phase setup
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx curl procps ffmpeg libgl1 libglib2.0-0 > /dev/null
  service nginx stop > /dev/null 2>&1 || true              # ใช้ config ของเรา ไม่ใช้ของ distro
  python3 -m pip install -q "ultralytics==8.4.254" "fastapi==0.168.4" "uvicorn==0.58.0" matplotlib pyyaml pillow
  python3 -c 'import torch; n = torch.cuda.device_count(); assert torch.cuda.is_available() and n == 2, n; print("GPU", n, torch.cuda.get_device_name(0))' \
    || die "torch ต้องเห็น GPU 2 ใบ"
}

data()  { need ROBOFLOW_API_KEY; phase setup; python3 "$AI/train/prep_data.py" --manifest "$HW/hidden_eval/manifest.csv"; }

train() {
  phase train
  local code=0
  python3 "$AI/train/train_yolo.py" || code=$?
  phase eval                                               # ออกจากช่วง train ทันที แม้เทรนล้ม (K5: ไม่เกิน 60 นาที)
  [ "$code" = 0 ] || die "train_yolo.py จบด้วยรหัส $code"
}

evaluate() {
  need AI_API_KEY; phase eval
  local model
  for model in baseline trained; do                        # ผ่าน NGINX ของแบบที่ 3 ทั้ง 2 รอบ
    "$LAUNCH" start c3 "$model"
    python3 "$AI/eval/run_eval.py" --set val --model "$model"
    python3 "$AI/eval/run_eval.py" --set hidden --model "$model"
  done
  python3 "$AI/eval/metrics.py" "$RESULTS/train/val_predictions.jsonl"
}

serve() {
  need AI_API_KEY; phase serve
  "$LAUNCH" start c3 trained
  say "พร้อมรับเว็บ · ทำขั้น C1 จากเครื่องเรา (RUNBOOK ข้อ 4) แล้วรัน: $0 bench"
}

load() {
  need AI_API_KEY; phase load
  local config
  for config in c1 c2 c3; do
    "$LAUNCH" start "$config" trained
    python3 "$AI/loadgen/run_loadgen.py" --config "$config"
  done
}

failover() { need AI_API_KEY; phase failover; python3 "$AI/loadgen/run_loadgen.py" --failover; }

check() {
  python3 "$AI/loadgen/run_loadgen.py" --verify
  if [ -n "${AI_API_KEY:-}" ] && grep -rlF -- "$AI_API_KEY" "$RESULTS"; then die "พบ API key ในไฟล์ข้างบน ห้าม commit"; fi
  say "ผ่าน · ทำต่อตาม RUNBOOK ข้อ 6"
}

[ $# = 1 ] || die "ใช้: $0 model | bench | install | data | train | eval | serve | load | failover | check"
mkdir -p "$RESULTS"
check_machine
case "$1" in
  model) need ROBOFLOW_API_KEY AI_API_KEY; install; data; train; evaluate; serve ;;
  bench) load; failover; check ;;
  eval) evaluate ;;
  install|data|train|serve|load|failover|check) "$1" ;;
  *) die "ไม่รู้จักขั้น $1" ;;
esac
