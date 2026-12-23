#!/usr/bin/env python3
"""SiteGate - ขั้น C3 และ C4: ยิงโหลดผ่าน NGINX ตาม protocol กลางของแทร็ก A (รันบนเครื่องที่เช่า)

    export NONCE=... AI_API_KEY=...
    python run_loadgen.py --config c1          # ไล่ขั้น N จนถึงกติกาหยุด · ทำ c2 และ c3 ต่อ (ช่วง `load`)
    python run_loadgen.py --failover           # 90 วินาที หยุดกลุ่ม GPU 1 ที่วินาทีที่ 30 (ช่วง `failover`)
    python run_loadgen.py --summary            # คำนวณ summary.json ใหม่จาก loadgen_raw.jsonl
    python run_loadgen.py --verify             # ตรวจ request_id กับ nginx_access.log แบบ 1:1 (K7 · K8)

ไฟล์ใน <results>/serving/: loadgen_raw.jsonl (เขียนต่อท้ายขณะรัน) · summary.json · failover_timeline.json
closed-loop ไม่มี think time · ผู้ใช้ u ส่งครั้งที่ j ด้วย ORDER[(u + j) % len(ORDER)] · ไม่ส่งซ้ำเมื่อ error
ทุกตัวเลขใน summary.json คำนวณจาก loadgen_raw.jsonl เท่านั้น
"""
from __future__ import annotations

import argparse
import asyncio
import base64
import json
import math
import os
import signal
import subprocess
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

AI = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(AI / "eval"), str(AI / "train")]
from run_eval import load_items  # noqa: E402  ตรวจ sha256 กับ manifest.csv และเรียงตาม ORDER

LEVELS = (1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256)
WARMUP_S, MEASURE_S, TIMEOUT_S = 10, 60, 60
SLO = {"p95_ms": 500, "error_rate_pct": 1}  # p95 <= 500 และ error rate < 1
FAILOVER_S, STOP_AT_S = 90, 30
HOST, PORT = "127.0.0.1", 8080
UPSTREAM_PORTS = {*range(8101, 8105), *range(8201, 8205)}


def die(msg: str) -> None:
    raise SystemExit(f"[loadgen] {msg}")


def say(msg: str) -> None:
    print(f"[loadgen] {msg}", flush=True)


def iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def ms(text: str) -> int:
    """เวลา ISO -> มิลลิวินาทีเป็นจำนวนเต็ม (ค่าเดียวกับที่ผู้ตรวจอ่านได้จากไฟล์)"""
    return round(datetime.fromisoformat(text.replace("Z", "+00:00")).timestamp() * 1000)


def write_json(path: Path, data: dict) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


# ---------- HTTP ----------

def http_bytes(method: str, path: str, key: str, body: bytes = b"", item_id: str = "") -> bytes:
    extra = f"Content-Type: application/json\r\nX-Item-Id: {item_id}\r\nX-Attempt: 1\r\n" if body else ""
    head = (f"{method} {path} HTTP/1.1\r\nHost: {HOST}:{PORT}\r\nAuthorization: Bearer {key}\r\n"
            f"{extra}Content-Length: {len(body)}\r\n\r\n")
    return head.encode() + body


def item_request(item: dict, key: str) -> bytes:
    path = item["path"]
    return http_bytes("POST", "/v1/detect", key, json.dumps({
        "item_id": item["id"], "filename": path.name,
        "mime": "image/png" if path.suffix.lower() == ".png" else "image/jpeg",
        "image_b64": base64.b64encode(path.read_bytes()).decode("ascii"),
    }).encode(), item["id"])


class Client:
    """HTTP/1.1 keep-alive 1 สายต่อผู้ใช้จำลอง 1 คน · ส่งแต่ละคำขอครั้งเดียว ไม่ต่อใหม่แล้วส่งซ้ำเอง"""

    def __init__(self):
        self.reader = self.writer = None

    def close(self) -> None:
        if self.writer:
            self.writer.close()
        self.reader = self.writer = None

    async def send(self, request: bytes, row: dict) -> bytes:
        if self.writer is None:
            self.reader, self.writer = await asyncio.open_connection(HOST, PORT)
        self.writer.write(request)
        await self.writer.drain()
        head = await self.reader.readuntil(b"\r\n\r\n")
        row["t_first"] = iso(time.time())
        lines = head.decode("latin-1").split("\r\n")
        headers = {k.strip().lower(): v.strip() for k, _, v in (line.partition(":") for line in lines[1:] if line)}
        row["request_id"], row["x_upstream"] = headers.get("x-request-id"), headers.get("x-upstream")
        body = await self.reader.readexactly(int(headers["content-length"]))
        row["status"] = int(lines[0].split()[1])
        if headers.get("connection", "").lower() == "close":
            self.close()
        return body


async def one_request(client: Client, request: bytes, row: dict) -> None:
    row["t_start"] = iso(time.time())
    try:
        body = await asyncio.wait_for(client.send(request, row), TIMEOUT_S)
        if row["status"] != 200:
            row["error"] = f"HTTP {row['status']}"
        elif b'"answer"' not in body:
            row["error"] = "คำตอบไม่มี answer"
    except (OSError, EOFError, asyncio.TimeoutError, asyncio.LimitOverrunError, ValueError, KeyError, IndexError) as exc:
        client.close()
        row["status"] = 0
        row["error"] = "timeout" if isinstance(exc, asyncio.TimeoutError) else f"{type(exc).__name__}: {exc}"
    row["t_end"] = iso(time.time())  # เวลาที่คำขอนี้จบ ทั้งสำเร็จและไม่สำเร็จ


async def run_users(args, items: list[dict], fh, config: str, n: int, run: int, seconds: float, on_start=None) -> None:
    """ผู้ใช้ n คนส่งต่อเนื่อง `seconds` วินาที แล้วรอคำขอที่ค้างจนจบ · ทุกคำขอถูกบันทึก"""
    level_start = time.time()
    side = asyncio.create_task(on_start(level_start)) if on_start else None

    async def user(u: int) -> None:
        client, j = Client(), 0
        while time.time() < level_start + seconds:
            item = items[(u + j) % len(items)]
            row = {"tag": args.tag, "config": config, "n": n, "run": run, "user": u, "item_id": item["id"],
                   "request_id": None, "x_upstream": None, "level_start": iso(level_start),
                   "t_start": None, "t_first": None, "t_end": None, "status": 0, "error": None}
            await one_request(client, item["request"], row)
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
            j += 1
            if row["error"]:
                await asyncio.sleep(0)
        client.close()

    await asyncio.gather(*(user(u) for u in range(n)))
    fh.flush()
    if side:
        await side


# ---------- คำนวณจาก loadgen_raw.jsonl ----------

def read_raw(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with open(path, encoding="utf-8") as fh:
        return [json.loads(line) for line in fh if line.strip()]


def percentile(values: list[int], q_pct: int) -> int:
    """nearest-rank: xs[ceil(q * len) - 1] ด้วยจำนวนเต็ม"""
    xs = sorted(values)
    return xs[-(-q_pct * len(xs) // 100) - 1]


def level_stats(rows: list[dict]) -> dict:
    start = ms(rows[0]["level_start"])
    counted = [r for r in rows if start + WARMUP_S * 1000 <= ms(r["t_start"]) < start + (WARMUP_S + MEASURE_S) * 1000]
    good = [ms(r["t_end"]) - ms(r["t_start"]) for r in counted if r["error"] is None]
    errors = len(counted) - len(good)
    p95 = percentile(good, 95) if good else None
    return {
        "n": rows[0]["n"], "run": rows[0]["run"], "requests": len(counted), "errors": errors,
        "error_rate_pct": round(errors * 100 / len(counted), 6) if counted else 100.0,
        "throughput_rps": round(len(good) / MEASURE_S, 4), "p95_ms": p95,
        "p50_ms": percentile(good, 50) if good else None,
        "pass": bool(good) and p95 <= SLO["p95_ms"] and errors * 100 < SLO["error_rate_pct"] * len(counted),
    }


def failover_stats(rows: list[dict], timeline: dict) -> dict:
    t0, stop = ms(timeline["t0_utc"]), ms(timeline["stop_utc"])
    errors = [0, 0, 0]
    for r in rows:
        if r["error"] is None:
            continue
        at = ms(r["t_start"]) - t0
        if at < STOP_AT_S * 1000:
            errors[1 if ms(r["t_end"]) > stop else 0] += 1  # เริ่มก่อนวินาทีที่ 30 แต่ยังค้างตอนหยุด = ช่วงที่ 2
        else:
            errors[1 if at < (STOP_AT_S + 10) * 1000 else 2] += 1
    return {"n_users": rows[0]["n"], "requests": len(rows), "errors_0_30": errors[0], "errors_30_40": errors[1],
            "errors_40_90": errors[2], "pass": errors[2] == 0}


def summarize(serving: Path, tag: str) -> dict:
    groups: dict[tuple, list[dict]] = {}
    for r in read_raw(serving / "loadgen_raw.jsonl"):
        groups.setdefault((r["config"], r["n"], r["run"]), []).append(r)
    summary: dict = {"tag": tag, "slo": SLO}
    for config in ("c1", "c2", "c3"):
        levels = [level_stats(rows) for (c, _, _), rows in groups.items() if c == config]
        if levels:
            summary[config] = {"capacity": max((v["n"] for v in levels if v["run"] == 1 and v["pass"]), default=0),
                               "levels": levels}
    first = [rows for (c, _, run), rows in groups.items() if c == "failover" and run == 1]
    timeline = serving / "failover_timeline.json"
    if first and timeline.exists():
        summary["failover"] = failover_stats(first[0], json.loads(timeline.read_text("utf-8")))
    write_json(serving / "summary.json", summary)
    return summary


def verify(serving: Path) -> int:
    """ทุก request_id ใน loadgen_raw.jsonl ต้องพบใน nginx_access.log บรรทัดเดียว และค่าตรงกัน"""
    logged: dict[str, list[list[str]]] = {}
    with open(serving / "nginx_access.log", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            cols = line.rstrip("\n").split("|")
            logged.setdefault(cols[0], []).append(cols)
    rows = read_raw(serving / "loadgen_raw.jsonl")
    problems, seen, share, no_id, matched = Counter(), set(), Counter(), 0, 0
    for r in rows:
        rid = r["request_id"]
        if rid is None:
            no_id += 1  # ไม่ได้ header กลับมา (timeout หรือเชื่อมต่อไม่ได้) · โจทย์ให้บันทึก null
            continue
        hits = logged.get(rid, [])
        problems["request_id ซ้ำใน loadgen_raw"] += rid in seen
        seen.add(rid)
        if len(hits) != 1:
            problems[f"พบใน nginx_access.log {len(hits)} บรรทัด"] += 1
            continue
        matched += 1
        _, msec, upstream, *_ = hits[0]
        problems["x_upstream ไม่ตรง"] += upstream != r["x_upstream"]
        problems["เวลาจบต่างเกิน 2 วินาที"] += abs(ms(r["t_end"]) - float(msec) * 1000) > 2000
        addresses = [a.strip().rpartition(":") for a in upstream.replace(" : ", ",").split(",")]
        problems["upstream นอกตาราง 2 แทร็ก"] += any(
            h != HOST or not p.isdigit() or int(p) not in UPSTREAM_PORTS for h, _, p in addresses)
        if r["config"] == "c3":
            share["GPU 0" if addresses[-1][2].startswith("81") else "GPU 1"] += 1
    if share and min(share["GPU 0"], share["GPU 1"]) * 5 < sum(share.values()):
        problems["c3 มีกลุ่ม GPU ที่ได้งานต่ำกว่า 20%"] += 1
    problems = +problems
    say(f"ตรวจ {len(rows)} คำขอ · จับคู่ได้ {matched} · ไม่มี request_id {no_id} · สัดส่วน c3 {dict(share)}")
    for name, count in problems.items():
        print(f"[ผิด] {name}: {count}", file=sys.stderr)
    return 3 if problems else 0


# ---------- ก่อนยิงและ Failover ----------

async def preflight(args, key: str) -> dict:
    """GET /v1/health ผ่าน NGINX 1 ครั้ง: กัน key ผิด โมเดลผิด หรือเปิดผิดแบบ ก่อนเสียรอบแรกซึ่งเป็นรอบที่ถูกตรวจ"""
    row: dict = {}
    client = Client()
    try:
        body = await asyncio.wait_for(client.send(http_bytes("GET", "/v1/health", key), row), 10)
        health = json.loads(body)
    except (OSError, EOFError, asyncio.TimeoutError, ValueError, KeyError) as exc:
        die(f"NGINX ไม่พร้อม: {type(exc).__name__}: {exc}")
    finally:
        client.close()
    if row["status"] != 200:
        die(f"/v1/health ตอบ HTTP {row['status']} · ตรวจ AI_API_KEY และ launch_2gpu.sh status")
    if health["model"] != "trained":
        die(f"server เปิดโมเดล {health['model']} · ต้องวัดด้วย trained")
    running = (args.hw / "run" / "serving").read_text("utf-8").split()[0]
    want = "c3" if args.failover else args.config
    if running != want or (health["max_batch"] == 1) != (want == "c1"):
        die(f"เปิดอยู่แบบ {running} (MAX_BATCH={health['max_batch']}) แต่จะวัด {want}")
    return health


def gpu1_processes(run_dir: Path) -> dict[str, int]:
    found = {}
    for pid_file in sorted(run_dir.glob("serve_82*.pid")):
        port, pid = pid_file.stem[-4:], int(pid_file.read_text())
        try:
            cmd = Path(f"/proc/{pid}/cmdline").read_bytes().replace(b"\0", b" ")
        except OSError:
            continue
        if f"serve.py --port {port} ".encode() in cmd:
            found[f"{HOST}:{port}"] = pid
    return found


def alive(pid: int) -> bool:
    try:
        return Path(f"/proc/{pid}/stat").read_text().rpartition(")")[2].split()[0] != "Z"
    except OSError:
        return False


async def failover(args, items, fh, serving: Path, n: int, run: int) -> None:
    targets = gpu1_processes(args.hw / "run")
    if not targets:
        die("ไม่พบ process ของกลุ่ม GPU 1")
    timeline = {"tag": args.tag, "t0_utc": None, "stop_utc": None, "restart_utc": None,
                "stopped_upstreams": list(targets), "n_users": n}
    path = serving / "failover_timeline.json"

    async def stop_gpu1(t0: float) -> None:
        timeline["t0_utc"] = iso(t0)
        await asyncio.sleep(t0 + STOP_AT_S - time.time())
        timeline["stop_utc"] = iso(time.time())
        # SIGTERM ปิดพอร์ตทันที NGINX จึงบันทึก connect() failed · ตัวที่ยังไม่จบใน 5 วินาทีใช้ SIGKILL
        for pid in targets.values():
            os.kill(pid, signal.SIGTERM)
        say(f"วินาทีที่ {time.time() - t0:.1f}: หยุด {', '.join(targets)}")
        write_json(path, timeline)
        for _ in range(50):
            if not any(map(alive, targets.values())):
                break
            await asyncio.sleep(0.1)
        for pid in filter(alive, targets.values()):
            os.kill(pid, signal.SIGKILL)

    await run_users(args, items, fh, "failover", n, run, FAILOVER_S, stop_gpu1)
    timeline["restart_utc"] = iso(time.time())  # เริ่มเปิดกลับหลังครบ 90 วินาทีและคำขอสุดท้ายจบแล้ว
    write_json(path, timeline)
    subprocess.run([str(AI / "serve" / "launch_2gpu.sh"), "start-gpu1"], check=True)


async def measure(args, items: list[dict], key: str, serving: Path) -> None:
    raw = serving / "loadgen_raw.jsonl"
    done = Counter()
    for r in read_raw(raw):
        done[r["config"], r["n"]] = max(done[r["config"], r["n"]], r["run"])
    config = "failover" if args.failover else args.config
    if any(c == config for c, _ in done) and not args.again:
        die(f"{raw} มีผลของ {config} แล้ว · ผู้ตรวจใช้รอบแรก · ถ้าตั้งใจวัดเพิ่มให้ใช้ --again (บันทึกเป็นรอบถัดไป)")
    health = await preflight(args, key)
    say(f"{config} · weights {health['weights_sha256'][:12]} · MAX_BATCH={health['max_batch']} · {len(items)} ภาพ")
    with open(raw, "a", encoding="utf-8", buffering=1 << 20) as fh:
        if args.failover:
            summary = summarize(serving, args.tag)
            if "c3" not in summary:
                die("ต้องวัด c3 ก่อน เพราะจำนวนผู้ใช้คิดจากความจุของ c3")
            n = max(1, math.floor(summary["c3"]["capacity"] * 0.5))
            await failover(args, items, fh, serving, n, done[config, n] + 1)
        else:
            failed = 0
            for n in args.levels:
                run = done[config, n] + 1
                await run_users(args, items, fh, config, n, run, WARMUP_S + MEASURE_S)
                stats = next(v for v in reversed(summarize(serving, args.tag)[config]["levels"])
                             if (v["n"], v["run"]) == (n, run))
                say(f"{config} N={n:<3} p95 {stats['p95_ms']} ms · {stats['throughput_rps']:.1f} คำขอ/วินาที · "
                    f"error {stats['errors']}/{stats['requests']} · {'ผ่าน' if stats['pass'] else 'ไม่ผ่าน'}")
                failed = 0 if stats["pass"] else failed + 1
                if failed == 2:
                    say("ไม่ผ่าน SLO 2 ขั้นติดกัน: หยุดตามกติกา")
                    break


def main() -> int:
    global WARMUP_S, MEASURE_S, FAILOVER_S, STOP_AT_S
    hw = Path(os.environ.get("HW_HOME", Path.home() / "hw"))
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    what = ap.add_mutually_exclusive_group(required=True)
    what.add_argument("--config", choices=("c1", "c2", "c3"))
    what.add_argument("--failover", action="store_true")
    what.add_argument("--summary", action="store_true")
    what.add_argument("--verify", action="store_true")
    ap.add_argument("--nonce", default=os.environ.get("NONCE", ""))
    ap.add_argument("--tag", default=os.environ.get("STUDENT_TAG", "hw-40a-jfk4by"))
    ap.add_argument("--hw", type=Path, default=hw)
    ap.add_argument("--hidden-dir", type=Path, default=None, help="ค่าเริ่มต้น <hw>/hidden_eval")
    ap.add_argument("--again", action="store_true", help="วัดซ้ำและบันทึกเป็น run ถัดไป")
    ap.add_argument("--smoke", action="store_true", help="ซ้อม: ขั้นละ 1+4 วินาที N = 1 2 4 · failover 32 วินาที หยุดที่ 8 · ไม่ตรวจ PHASE")
    args = ap.parse_args()
    args.results, args.set = args.hw / "results", "hidden"  # load_items ของ run_eval ใช้ 2 ค่านี้
    args.hidden_dir = args.hidden_dir or args.hw / "hidden_eval"
    serving = args.results / "serving"
    serving.mkdir(parents=True, exist_ok=True)
    args.levels = LEVELS
    if args.smoke:
        WARMUP_S, MEASURE_S, args.levels, FAILOVER_S, STOP_AT_S = 1, 4, LEVELS[:3], 32, 8
    if args.verify:
        return verify(serving)
    if not args.summary:
        phase, phase_file = "failover" if args.failover else "load", args.hw / "PHASE"
        if not args.smoke and (not phase_file.exists() or phase_file.read_text("utf-8").strip() != phase):
            die(f"{phase_file} ต้องเป็น `{phase}` ก่อนเริ่ม")
        if len(args.nonce) != 12 or not args.tag.endswith("-" + args.nonce[:6]):
            die("NONCE ไม่ตรงกับป้ายเครื่อง")
        key = os.environ.get("AI_API_KEY", "")
        if not key:
            die("ไม่พบ AI_API_KEY ใน environment")
        items = load_items(args)
        for item in items:
            item["request"] = item_request(item, key)
        asyncio.run(measure(args, items, key, serving))
    summary = summarize(serving, args.tag)
    say("ความจุ " + " · ".join(f"{c} = {summary[c]['capacity']}" for c in ("c1", "c2", "c3") if c in summary))
    if "failover" in summary:
        say(f"failover {summary['failover']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
