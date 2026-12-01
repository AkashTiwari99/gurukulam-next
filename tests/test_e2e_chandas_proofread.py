#!/usr/bin/env python3
"""
tests/test_e2e_chandas_proofread.py

Opaque-box End-to-End (E2E) test suite for Gurukulam:
- F1: Chandas Detector & Paninian Sandhi Diagnostics (src/lib/chandasDetector.ts)
- F2: Meter-Aware Shloka Formatting (src/lib/formatShloka.ts)
- F3: Standalone Strict TypeScript & Compilation Contract
- F4: Accessible Diagnostic Card Component (src/components/ShlokaDiagnosticCard.tsx)
- F5: Book Reader Integration & Proofread Mode (src/app/books/..., out/books/...)
- F6: Campus Dinacharya & Landmarks (src/app/campus/page.tsx, out/campus/index.html)

Structured into 4 Tiers (84 tests total):
- TestTier1Features (36 tests)
- TestTier2Boundaries (31 tests)
- TestTier3Combinations (10 tests)
- TestTier4Scenarios (7 scenarios)

Zero skips, zero mocks, zero internal module coupling.
"""

from __future__ import annotations

import atexit
import base64
import functools
import hashlib
import http.server
import json
import os
import re
import shutil
import socket
import socketserver
import struct
import subprocess
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from bs4 import BeautifulSoup


REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(REPO_ROOT, "out")
CONTENT_DIR = os.path.join(REPO_ROOT, "content")
SRC_DIR = os.path.join(REPO_ROOT, "src")
NODE_MODULES_DIR = os.path.join(REPO_ROOT, "node_modules")
CHROME_BIN = "/usr/bin/google-chrome"

CHANDAS_TS = os.path.join(SRC_DIR, "lib", "chandasDetector.ts")
FORMAT_TS = os.path.join(SRC_DIR, "lib", "formatShloka.ts")
DIAGNOSTIC_CARD_TSX = os.path.join(SRC_DIR, "components", "ShlokaDiagnosticCard.tsx")
CAMPUS_TSX = os.path.join(SRC_DIR, "app", "campus", "page.tsx")
GLOBALS_CSS = os.path.join(SRC_DIR, "styles", "globals.css")

METER_REGEX = {
    "shardulavikridita": re.compile(r"shardulavikridita|śārdūlavikrīḍita|शार्दूलविक्रीडित", re.I),
    "sragdhara": re.compile(r"sragdhara|sragdharā|स्रग्धरा", re.I),
    "upendravajra": re.compile(r"upendravajra|upendravajrā|उपेन्द्रवज्रा", re.I),
    "indravajra": re.compile(r"indravajra|indravajrā|इन्द्रवज्रा", re.I),
    "shalini": re.compile(r"shalini|śālinī|शालिनी", re.I),
    "bhujangaprayata": re.compile(r"bhujangaprayata|bhujaṅgaprayāta|भुजङ्गप्रयात", re.I),
    "vasantatilaka": re.compile(r"vasantatilaka|vasantatilakā|वसन्ततिलका", re.I),
    "malini": re.compile(r"malini|mālinī|मालिनी", re.I),
    "shikharini": re.compile(r"shikharini|śikhariṇī|शिखरिणी", re.I),
    "mandakranta": re.compile(r"mandakranta|mandākrāntā|मन्दाक्रान्ता", re.I),
    "upajati": re.compile(r"upajati|upajāti|उपजाति", re.I),
    "anushtubh": re.compile(r"anushtubh|anuṣṭubh|anustubh|अनुष्टुभ्|अनुष्टुप्", re.I),
    "arya": re.compile(r"arya|āryā|giti|gīti|आर्या|गीति", re.I),
    "vamshastha": re.compile(r"vamshastha|vaṃśastha|वंशस्थ", re.I),
}

ALL_DIAGNOSTIC_CODES = {
    "MISSING_ANUSVARA_OR_VISARGA",
    "UNEXPECTED_GURU_WEIGHT",
    "MISSING_TERMINAL_MAKARA_HALANT",
    "DROPPED_SYLLABLE",
    "EXTRA_SYLLABLE",
    "PADANTA_ANUSVARA_BEFORE_VOWEL",
    "PADANTA_MAKARA_BEFORE_CONSONANT",
    "ANUSHTUBH_CADENCE_ERROR",
    "PUNCTUATION_OR_SPACING_ERROR",
}

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
SHLOKA_LINE_PURE_RE = re.compile(r'<span class="shloka-line[^"]*">([^<]+)</span>')


def load_json(rel_path: str) -> Any:
    path = os.path.join(REPO_ROOT, rel_path)
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def utf16_slice(s: str, start: int, end: int) -> str:
    """Slice a Python string using JavaScript UTF-16 code-unit offsets."""
    b = s.encode("utf-16-le")
    return b[start * 2 : end * 2].decode("utf-16-le")


def utf16_len(s: str) -> int:
    return len(s.encode("utf-16-le")) // 2


def apply_autofix_py(text: str, fix: Dict[str, Any]) -> str:
    lines = text.split("\n")
    idx = fix["lineIndex"]
    line = lines[idx]
    b = line.encode("utf-16-le")
    prefix = b[: fix["charStart"] * 2].decode("utf-16-le")
    suffix = b[fix["charEnd"] * 2 :].decode("utf-16-le")
    lines[idx] = prefix + fix["replacement"] + suffix
    return "\n".join(lines)


def parse_hex_color(value: str) -> Optional[Tuple[int, int, int]]:
    value = value.strip()
    m = re.fullmatch(r"#([0-9a-fA-F]{6})", value)
    if not m:
        return None
    h = m.group(1)
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def relative_luminance(rgb: Tuple[int, int, int]) -> float:
    def channel(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast_ratio(c1: Tuple[int, int, int], c2: Tuple[int, int, int]) -> float:
    l1 = relative_luminance(c1)
    l2 = relative_luminance(c2)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


# ---------------------------------------------------------------------------
# Harness 1: Standalone TS -> Node CommonJS Bridge (F1, F2, F3)
# ---------------------------------------------------------------------------


class TsNodeHarness:
    """Compiles src/lib/chandasDetector.ts and src/lib/formatShloka.ts standalone."""

    def __init__(self) -> None:
        self.temp_dir = tempfile.mkdtemp(prefix="gurukulam_e2e_ts_")
        self._compiled = False
        self._compile_error: Optional[str] = None
        self.chandas_js = os.path.join(self.temp_dir, "chandasDetector.js")
        self.format_js = os.path.join(self.temp_dir, "formatShloka.js")

    def cleanup(self) -> None:
        if os.path.exists(self.temp_dir):
            shutil.rmtree(self.temp_dir, ignore_errors=True)

    def ensure_compiled(self) -> None:
        if self._compiled:
            if self._compile_error:
                raise AssertionError(self._compile_error)
            return
        self._compiled = True

        if not os.path.isfile(CHANDAS_TS):
            self._compile_error = f"Missing required module: {CHANDAS_TS}"
            raise AssertionError(self._compile_error)
        if not os.path.isfile(FORMAT_TS):
            self._compile_error = f"Missing required module: {FORMAT_TS}"
            raise AssertionError(self._compile_error)

        res = subprocess.run(
            [
                "npx",
                "tsc",
                CHANDAS_TS,
                FORMAT_TS,
                "--target",
                "es2020",
                "--module",
                "commonjs",
                "--strict",
                "--skipLibCheck",
                "--outDir",
                self.temp_dir,
            ],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=30,
        )
        if res.returncode != 0:
            self._compile_error = (
                f"Standalone strict tsc compilation failed (rc={res.returncode}):\n"
                f"{res.stdout}\n{res.stderr}"
            )
            raise AssertionError(self._compile_error)
        if not os.path.isfile(self.chandas_js) or not os.path.isfile(self.format_js):
            self._compile_error = (
                f"Compiled JS artifacts missing in {self.temp_dir}: "
                f"chandas={os.path.isfile(self.chandas_js)}, format={os.path.isfile(self.format_js)}"
            )
            raise AssertionError(self._compile_error)

    def run_js(self, script_body: str, payload: Any = None, timeout: int = 30) -> Any:
        self.ensure_compiled()
        wrapper = (
            f"const fs = require('fs');\n"
            f"const chandas = require({json.dumps(self.chandas_js)});\n"
            f"const fmt = require({json.dumps(self.format_js)});\n"
            f"const _rawIn = fs.readFileSync(0, 'utf8');\n"
            f"const input = _rawIn ? JSON.parse(_rawIn) : null;\n"
            f"{script_body}\n"
        )
        res = subprocess.run(
            ["node", "-e", wrapper],
            cwd=REPO_ROOT,
            input=json.dumps(payload, ensure_ascii=False),
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        if res.returncode != 0:
            raise AssertionError(
                f"Node execution failed (rc={res.returncode}):\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}"
            )
        out = res.stdout.strip()
        return json.loads(out) if out else None


# ---------------------------------------------------------------------------
# Harness 2: React SSR Harness for ShlokaDiagnosticCard (F4)
# ---------------------------------------------------------------------------


class ReactSsrHarness:
    """Compiles src/components/ShlokaDiagnosticCard.tsx with @/* mapping for SSR checks."""

    def __init__(self) -> None:
        self.temp_dir = tempfile.mkdtemp(prefix="gurukulam_e2e_ssr_")
        self.out_dir = os.path.join(self.temp_dir, "out")
        os.makedirs(self.out_dir, exist_ok=True)
        self._compiled = False
        self._compile_error: Optional[str] = None
        self.card_js = os.path.join(self.out_dir, "components", "ShlokaDiagnosticCard.js")

    def cleanup(self) -> None:
        if os.path.exists(self.temp_dir):
            shutil.rmtree(self.temp_dir, ignore_errors=True)

    def ensure_compiled(self) -> None:
        if self._compiled:
            if self._compile_error:
                raise AssertionError(self._compile_error)
            return
        self._compiled = True

        if not os.path.isfile(DIAGNOSTIC_CARD_TSX):
            self._compile_error = f"Missing required component: {DIAGNOSTIC_CARD_TSX}"
            raise AssertionError(self._compile_error)

        tsconfig_path = os.path.join(self.temp_dir, "tsconfig.json")
        tsconfig = {
            "compilerOptions": {
                "target": "es2020",
                "module": "commonjs",
                "moduleResolution": "node",
                "jsx": "react-jsx",
                "esModuleInterop": true_val(),
                "strict": true_val(),
                "skipLibCheck": true_val(),
                "rootDir": SRC_DIR,
                "outDir": self.out_dir,
                "baseUrl": REPO_ROOT,
                "paths": {"@/*": ["src/*"]},
            },
            "files": [DIAGNOSTIC_CARD_TSX],
        }
        with open(tsconfig_path, "w", encoding="utf-8") as f:
            json.dump(tsconfig, f)

        res = subprocess.run(
            ["npx", "tsc", "-p", tsconfig_path],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=30,
        )
        if res.returncode != 0:
            self._compile_error = (
                f"ShlokaDiagnosticCard.tsx compilation failed (rc={res.returncode}):\n"
                f"{res.stdout}\n{res.stderr}"
            )
            raise AssertionError(self._compile_error)
        if not os.path.isfile(self.card_js):
            self._compile_error = f"Compiled component JS missing: {self.card_js}"
            raise AssertionError(self._compile_error)

    def render_card(self, props: Dict[str, Any], with_on_apply_fix: bool = False) -> str:
        self.ensure_compiled()
        script = f"""
        const Module = require('module');
        const path = require('path');
        const outRoot = {json.dumps(self.out_dir)};
        const origResolve = Module._resolveFilename;
        Module._resolveFilename = function(request, parent, isMain, options) {{
          if (request.startsWith('@/')) {{
            return origResolve.call(this, path.join(outRoot, request.slice(2)), parent, isMain, options);
          }}
          return origResolve.call(this, request, parent, isMain, options);
        }};
        const React = require('react');
        const ReactDOMServer = require('react-dom/server');
        const mod = require({json.dumps(self.card_js)});
        const Card = mod.ShlokaDiagnosticCard || mod.default;
        if (typeof Card !== 'function') {{
          throw new Error('ShlokaDiagnosticCard export is not a React component function');
        }}
        const props = JSON.parse(process.env.SSR_PROPS);
        if ({'true' if with_on_apply_fix else 'false'}) {{
          props.onApplyFix = function() {{}};
        }}
        const html = ReactDOMServer.renderToStaticMarkup(React.createElement(Card, props));
        process.stdout.write(JSON.stringify({{ html }}));
        """
        env = os.environ.copy()
        env["NODE_PATH"] = NODE_MODULES_DIR
        env["SSR_PROPS"] = json.dumps(props, ensure_ascii=False)
        res = subprocess.run(
            ["node", "-e", script],
            cwd=REPO_ROOT,
            env=env,
            capture_output=True,
            text=True,
            timeout=30,
        )
        if res.returncode != 0:
            raise AssertionError(
                f"SSR render failed (rc={res.returncode}):\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}"
            )
        return json.loads(res.stdout)["html"]


def true_val() -> bool:
    return True


# ---------------------------------------------------------------------------
# Harness 3: In-process HTTP Server & Stdlib RFC 6455 Chrome CDP Client (F4-F6)
# ---------------------------------------------------------------------------


class _QuietStaticHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        return


class _QuietThreadingHTTPServer(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request: Any, client_address: Any) -> None:
        import sys
        _, exc, _ = sys.exc_info()
        if isinstance(exc, (BrokenPipeError, ConnectionResetError)):
            return
        super().handle_error(request, client_address)


class StaticOutServer:
    """Serves out/ on 127.0.0.1:0 in a background thread."""

    def __init__(self, directory: str = OUT_DIR) -> None:
        if not os.path.isdir(directory):
            raise AssertionError(f"Static export directory missing: {directory}")
        handler = functools.partial(_QuietStaticHandler, directory=directory)
        self.httpd = _QuietThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.port = self.httpd.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self._thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self._thread.start()

    def close(self) -> None:
        try:
            self.httpd.shutdown()
            self.httpd.server_close()
        except Exception:
            pass


class SimpleCdpWebSocket:
    """Minimal stdlib RFC 6455 WebSocket client for Chrome DevTools Protocol."""

    def __init__(self, ws_url: str, timeout: float = 15.0) -> None:
        parsed = urllib.parse.urlparse(ws_url)
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or 80
        path = parsed.path or "/"
        if parsed.query:
            path = f"{path}?{parsed.query}"

        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.sock.settimeout(timeout)
        self._buf = bytearray()
        self._next_id = 1
        self.events: List[Dict[str, Any]] = []

        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {host}:{port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode("ascii"))

        while b"\r\n\r\n" not in self._buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise ConnectionError("WebSocket handshake EOF")
            self._buf.extend(chunk)

        hdr_end = self._buf.index(b"\r\n\r\n") + 4
        header_bytes = bytes(self._buf[:hdr_end])
        del self._buf[:hdr_end]
        header_text = header_bytes.decode("latin-1")
        if "101" not in header_text.splitlines()[0]:
            raise ConnectionError(f"WebSocket handshake rejected: {header_text}")

        expected_accept = base64.b64encode(
            hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode("ascii")).digest()
        ).decode("ascii")
        if expected_accept not in header_text:
            raise ConnectionError("Invalid Sec-WebSocket-Accept from Chrome CDP")

    def _read_exact(self, n: int) -> bytes:
        while len(self._buf) < n:
            chunk = self.sock.recv(max(4096, n - len(self._buf)))
            if not chunk:
                raise ConnectionError("WebSocket closed unexpectedly")
            self._buf.extend(chunk)
        out = bytes(self._buf[:n])
        del self._buf[:n]
        return out

    def _send_frame(self, opcode: int, payload: bytes) -> None:
        header = bytearray([0x80 | (opcode & 0x0F)])
        length = len(payload)
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))
        mask = os.urandom(4)
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        self.sock.sendall(bytes(header) + masked)

    def _recv_message(self) -> str:
        fragments: List[bytes] = []
        while True:
            b1, b2 = self._read_exact(2)
            fin = (b1 & 0x80) != 0
            opcode = b1 & 0x0F
            masked = (b2 & 0x80) != 0
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._read_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._read_exact(8))[0]
            mask_key = self._read_exact(4) if masked else b""
            payload = self._read_exact(length)
            if masked:
                payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(payload))

            if opcode == 0x8:  # Close
                raise ConnectionError("CDP WebSocket closed by Chrome")
            if opcode == 0x9:  # Ping
                self._send_frame(0xA, payload)
                continue
            if opcode == 0xA:  # Pong
                continue
            fragments.append(payload)
            if fin:
                return b"".join(fragments).decode("utf-8")

    def call(self, method: str, params: Optional[Dict[str, Any]] = None, timeout: float = 15.0) -> Dict[str, Any]:
        msg_id = self._next_id
        self._next_id += 1
        req = json.dumps({"id": msg_id, "method": method, "params": params or {}})
        self._send_frame(0x1, req.encode("utf-8"))
        deadline = time.monotonic() + timeout
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError(f"CDP call timed out: {method}")
            self.sock.settimeout(remaining)
            raw = self._recv_message()
            data = json.loads(raw)
            if data.get("id") == msg_id:
                if "error" in data:
                    raise RuntimeError(f"CDP error for {method}: {data['error']}")
                return data.get("result", {})
            self.events.append(data)

    def drain_events(self, timeout: float = 0.05) -> None:
        old_timeout = self.sock.gettimeout()
        self.sock.settimeout(timeout)
        try:
            while True:
                raw = self._recv_message()
                self.events.append(json.loads(raw))
        except (socket.timeout, TimeoutError, ConnectionError):
            pass
        finally:
            self.sock.settimeout(old_timeout)

    def close(self) -> None:
        try:
            self._send_frame(0x8, b"")
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass


class HeadlessChromeCdp:
    """Manages a headless google-chrome instance and CDP WebSocket session."""

    def __init__(self) -> None:
        if not os.path.exists(CHROME_BIN):
            raise AssertionError(f"Headless Chrome binary missing at {CHROME_BIN}")
        self.user_data_dir = tempfile.mkdtemp(prefix="gurukulam_e2e_chrome_")
        self.proc: Optional[subprocess.Popen[str]] = None
        self.ws: Optional[SimpleCdpWebSocket] = None
        self.debug_port: Optional[int] = None
        self._start()

    def _start(self) -> None:
        cmd = [
            CHROME_BIN,
            "--headless",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--no-first-run",
            "--no-default-browser-check",
            "--remote-debugging-port=0",
            f"--user-data-dir={self.user_data_dir}",
            "about:blank",
        ]
        self.proc = subprocess.Popen(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
        )
        port_file = os.path.join(self.user_data_dir, "DevToolsActivePort")
        deadline = time.monotonic() + 15.0
        stderr_lines: List[str] = []

        def _read_stderr() -> None:
            assert self.proc is not None and self.proc.stderr is not None
            for line in self.proc.stderr:
                stderr_lines.append(line)
                m = re.search(r"DevTools listening on ws://127\.0\.0\.1:(\d+)/", line)
                if m and self.debug_port is None:
                    self.debug_port = int(m.group(1))

        reader = threading.Thread(target=_read_stderr, daemon=True)
        reader.start()

        while time.monotonic() < deadline and self.debug_port is None:
            if os.path.isfile(port_file):
                try:
                    with open(port_file, "r", encoding="utf-8") as f:
                        first_line = f.readline().strip()
                        if first_line.isdigit():
                            self.debug_port = int(first_line)
                            break
                except OSError:
                    pass
            if self.proc.poll() is not None:
                break
            time.sleep(0.05)

        if self.debug_port is None:
            self.close()
            raise RuntimeError(f"Chrome failed to open DevTools port. stderr={''.join(stderr_lines)}")

        target_ws = None
        while time.monotonic() < deadline:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{self.debug_port}/json/list", timeout=2) as resp:
                    targets = json.loads(resp.read().decode("utf-8"))
                for t in targets:
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        target_ws = t["webSocketDebuggerUrl"]
                        break
                if target_ws:
                    break
            except Exception:
                pass
            time.sleep(0.05)

        if not target_ws:
            self.close()
            raise RuntimeError("No page WebSocket target found in Chrome /json/list")

        self.ws = SimpleCdpWebSocket(target_ws, timeout=15.0)
        self.ws.call("Page.enable")
        self.ws.call("Runtime.enable")
        self.ws.call("Log.enable")

    def reset_events(self) -> None:
        if self.ws:
            self.ws.drain_events(0.02)
            self.ws.events.clear()

    def navigate(self, url: str, settle_ms: int = 350, clear_storage: bool = False) -> None:
        assert self.ws is not None
        if clear_storage:
            try:
                self.evaluate("try { localStorage.clear(); sessionStorage.clear(); } catch (_) {}")
            except Exception:
                pass
        self.reset_events()
        self.ws.call("Page.navigate", {"url": url}, timeout=20.0)
        self.evaluate(
            f"""
            new Promise((resolve) => {{
              const check = () => {{
                if (document.readyState === 'complete') {{
                  setTimeout(() => resolve(true), {settle_ms});
                }} else {{
                  setTimeout(check, 50);
                }}
              }};
              check();
            }})
            """,
            await_promise=True,
            timeout=20.0,
        )
        self.ws.drain_events(0.05)

    def evaluate(self, expression: str, await_promise: bool = False, timeout: float = 15.0) -> Any:
        assert self.ws is not None
        res = self.ws.call(
            "Runtime.evaluate",
            {
                "expression": expression,
                "returnByValue": True,
                "awaitPromise": await_promise,
            },
            timeout=timeout,
        )
        if "exceptionDetails" in res:
            raise AssertionError(f"JS exception during evaluate: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def reload(self, settle_ms: int = 350) -> None:
        assert self.ws is not None
        self.reset_events()
        self.ws.call("Page.reload", {"ignoreCache": True}, timeout=20.0)
        self.evaluate(
            f"""
            new Promise((resolve) => {{
              const check = () => {{
                if (document.readyState === 'complete') {{
                  setTimeout(() => resolve(true), {settle_ms});
                }} else {{
                  setTimeout(check, 50);
                }}
              }};
              check();
            }})
            """,
            await_promise=True,
            timeout=20.0,
        )
        self.ws.drain_events(0.05)

    def get_errors(self) -> List[str]:
        assert self.ws is not None
        self.ws.drain_events(0.05)
        errs: List[str] = []
        for ev in self.ws.events:
            method = ev.get("method")
            params = ev.get("params", {})
            if method == "Runtime.exceptionThrown":
                details = params.get("exceptionDetails", {})
                errs.append(f"Exception: {details.get('text')} {details.get('exception', {}).get('description', '')}")
            elif method == "Runtime.consoleAPICalled" and params.get("type") == "error":
                args = " ".join(str(a.get("value") or a.get("description") or "") for a in params.get("args", []))
                errs.append(f"console.error: {args}")
            elif method == "Log.entryAdded":
                entry = params.get("entry", {})
                if entry.get("level") == "error":
                    url = entry.get("url", "")
                    if "/gurukulam-next/fonts/" in url:
                        continue
                    errs.append(f"Log error: {entry.get('text', '')} ({url})")
        return errs

    def close(self) -> None:
        if self.ws:
            self.ws.close()
            self.ws = None
        if self.proc:
            try:
                self.proc.terminate()
                self.proc.wait(timeout=5)
            except Exception:
                try:
                    self.proc.kill()
                    self.proc.wait(timeout=3)
                except Exception:
                    pass
            self.proc = None
        if os.path.exists(self.user_data_dir):
            shutil.rmtree(self.user_data_dir, ignore_errors=True)


# Shared module-level harnesses lazily created and always torn down at exit
_SHARED_TS: Optional[TsNodeHarness] = None
_SHARED_SSR: Optional[ReactSsrHarness] = None
_SHARED_SERVER: Optional[StaticOutServer] = None
_SHARED_CHROME: Optional[HeadlessChromeCdp] = None


def get_ts_harness() -> TsNodeHarness:
    global _SHARED_TS
    if _SHARED_TS is None:
        _SHARED_TS = TsNodeHarness()
    return _SHARED_TS


def get_ssr_harness() -> ReactSsrHarness:
    global _SHARED_SSR
    if _SHARED_SSR is None:
        _SHARED_SSR = ReactSsrHarness()
    return _SHARED_SSR


def get_browser() -> Tuple[StaticOutServer, HeadlessChromeCdp]:
    global _SHARED_SERVER, _SHARED_CHROME
    if _SHARED_SERVER is None:
        _SHARED_SERVER = StaticOutServer(OUT_DIR)
    if _SHARED_CHROME is None:
        _SHARED_CHROME = HeadlessChromeCdp()
    return _SHARED_SERVER, _SHARED_CHROME


@atexit.register
def _cleanup_shared_harnesses() -> None:
    global _SHARED_TS, _SHARED_SSR, _SHARED_SERVER, _SHARED_CHROME
    if _SHARED_CHROME is not None:
        _SHARED_CHROME.close()
        _SHARED_CHROME = None
    if _SHARED_SERVER is not None:
        _SHARED_SERVER.close()
        _SHARED_SERVER = None
    if _SHARED_SSR is not None:
        _SHARED_SSR.cleanup()
        _SHARED_SSR = None
    if _SHARED_TS is not None:
        _SHARED_TS.cleanup()
        _SHARED_TS = None


# ---------------------------------------------------------------------------
# Browser DOM Helpers (Opaque-box, accessible selectors only)
# ---------------------------------------------------------------------------


PROOFREAD_BTN_JS = """
(() => {
  const btns = Array.from(document.querySelectorAll('button'));
  return btns.find(b => {
    const label = [b.innerText, b.getAttribute('aria-label'), b.getAttribute('title')].filter(Boolean).join(' ');
    return /proofread|प्रूफरीड|छन्दः.*परीक्षण|शुद्धि/i.test(label) || b.hasAttribute('aria-pressed') && /proof|छन्द|प्रूफ/i.test(label);
  }) || null;
})()
"""


def browser_find_proofread_button(chrome: HeadlessChromeCdp) -> Optional[Dict[str, Any]]:
    return chrome.evaluate(
        f"""
        (() => {{
          const btn = {PROOFREAD_BTN_JS};
          if (!btn) return null;
          return {{
            text: (btn.innerText || '').trim(),
            ariaPressed: btn.getAttribute('aria-pressed'),
            ariaLabel: btn.getAttribute('aria-label')
          }};
        }})()
        """
    )


def browser_click_proofread_toggle(chrome: HeadlessChromeCdp) -> Dict[str, Any]:
    res = chrome.evaluate(
        f"""
        (() => {{
          const btn = {PROOFREAD_BTN_JS};
          if (!btn) return null;
          btn.click();
          return {{ clicked: true, ariaPressed: btn.getAttribute('aria-pressed') }};
        }})()
        """
    )
    if not res:
        raise AssertionError("Proofread Mode toggle button not found in DOM")
    chrome.evaluate("new Promise(r => setTimeout(r, 150))", await_promise=True)
    return res


def browser_get_proofread_snapshot(chrome: HeadlessChromeCdp) -> Dict[str, Any]:
    return chrome.evaluate(
        """
        (() => {
          const bodyText = document.body ? document.body.innerText : '';
          const lines = Array.from(document.querySelectorAll('.shloka-line'));
          const nestedLineTags = lines.filter(el => el.children.length > 0).length;
          const marksInLines = document.querySelectorAll('.shloka-line mark').length;
          const prastaraButtons = Array.from(document.querySelectorAll('button')).filter(b => {
            const lbl = [b.innerText, b.getAttribute('aria-label'), b.getAttribute('title')].filter(Boolean).join(' ');
            return /prastara|प्रस्तार/i.test(lbl);
          }).length;
          const autoFixButtons = Array.from(document.querySelectorAll('button')).filter(b => {
            const lbl = [b.innerText, b.getAttribute('aria-label'), b.getAttribute('title')].filter(Boolean).join(' ');
            return /auto.?fix|सुधार|ठीक/i.test(lbl);
          }).length;
          const shuddhamCount = (bodyText.match(/छन्दः\\s*शुद्धम्/g) || []).length;
          const meterMatches = (bodyText.match(/शार्दूलविक्रीडित|अनुष्टुभ्|अनुष्टुप्|उपजाति|वसन्ततिलका|शालिनी|आर्या|Shardulavikridita|Anushtubh|Upajati|Vasantatilaka|Shalini|Arya/gi) || []).length;
          return {
            lineCount: lines.length,
            nestedLineTags,
            marksInLines,
            prastaraButtons,
            autoFixButtons,
            shuddhamCount,
            meterMatches,
            mainCount: document.querySelectorAll('main').length,
            mainIdCount: document.querySelectorAll('main#main-content').length,
            h1Count: document.querySelectorAll('h1').length,
          };
        })()
        """
    )


def assert_chandas_result_invariants(test: unittest.TestCase, text: str, res: Dict[str, Any]) -> None:
    for key in (
        "meterName",
        "meterType",
        "confidence",
        "isValid",
        "padas",
        "syllablesPerPada",
        "recommendedLayout",
        "diagnostics",
    ):
        test.assertIn(key, res, f"ChandasResult missing key {key!r}")
    test.assertIn(
        res["meterType"],
        {"samavritta", "ardhasamavritta", "vishamavritta", "anushtubh", "matra", "unknown", "prose"},
    )
    test.assertIn(res["recommendedLayout"], {"2-line", "3-line", "4-line", "prose"})
    lines = text.split("\n")
    for p in res["padas"]:
        for s in p.get("syllables", []):
            test.assertIn(s["weight"], {"L", "G"})
            test.assertGreaterEqual(s["lineIndex"], 0)
            test.assertLess(s["lineIndex"], len(lines))
            line_u16_len = utf16_len(lines[s["lineIndex"]])
            test.assertGreaterEqual(s["charStart"], 0)
            test.assertLessEqual(s["charStart"], s["charEnd"])
            test.assertLessEqual(s["charEnd"], line_u16_len)
    for d in res["diagnostics"]:
        test.assertIn(d["code"], ALL_DIAGNOSTIC_CODES)
        test.assertIn(d["severity"], {"error", "warning"})
        test.assertGreaterEqual(d["lineIndex"], 0)
        test.assertLess(d["lineIndex"], len(lines))
        line_u16_len = utf16_len(lines[d["lineIndex"]])
        test.assertGreaterEqual(d["charStart"], 0)
        test.assertLessEqual(d["charStart"], d["charEnd"])
        test.assertLessEqual(d["charEnd"], line_u16_len)
        test.assertTrue(isinstance(d["message"], str) and len(d["message"].strip()) > 0)
        if d.get("autoFix") is not None:
            fix = d["autoFix"]
            test.assertGreaterEqual(fix["lineIndex"], 0)
            test.assertLess(fix["lineIndex"], len(lines))
            fix_line_len = utf16_len(lines[fix["lineIndex"]])
            test.assertGreaterEqual(fix["charStart"], 0)
            test.assertLessEqual(fix["charStart"], fix["charEnd"])
            test.assertLessEqual(fix["charEnd"], fix_line_len)


# ===========================================================================
# TIER 1: FEATURE COVERAGE (36 tests across F1–F6)
# ===========================================================================


class TestTier1Features(unittest.TestCase):
    # --- F1: Chandas Detector & Diagnostics (10 tests) ---

    def test_f1_t1_samavritta_shardulavikridita_and_sragdhara(self) -> None:
        shardula = (
            "श्रीमद्राघवपादपद्मयुगलं पद्मार्चितं पद्मया\n"
            "पद्मस्थेन तु पद्मजेन विनुतं पद्माश्रयस्याप्तये ।\n"
            "यद्वेदैश्च नुतं सुखैकनिलयं सर्वाश्रयं निष्क्रियं\n"
            "शश्वच्छङ्करशङ्करं मुहुरहो सन्नौमि तल्लब्धये ॥ 1 ॥"
        )
        sragdhara = (
            "या सृष्टिः स्रष्टुराद्या वहति विधिहुतं या हविर्या च होत्री\n"
            "ये द्वे कालं विधत्तः श्रुतिविषयगुणा या स्थिता व्याप्य विश्वम् ।\n"
            "यामाहुः सर्वभूतप्रकृतिरिति यया प्राणिनः प्राणवन्तः\n"
            "प्रत्यक्षाभिः प्रपन्नस्तनुभिरवतु वस्ताभिरष्टाभिरीशः ॥ १ ॥"
        )
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              shardula: chandas.detectChandas(input.shardula),
              sragdhara: chandas.detectChandas(input.sragdhara)
            }));
            """,
            {"shardula": shardula, "sragdhara": sragdhara},
        )
        assert_chandas_result_invariants(self, shardula, out["shardula"])
        self.assertEqual(out["shardula"]["meterType"], "samavritta")
        self.assertRegex(out["shardula"]["meterName"], METER_REGEX["shardulavikridita"])
        self.assertEqual(out["shardula"]["syllablesPerPada"], [19, 19, 19, 19])
        self.assertTrue(out["shardula"]["isValid"])

        assert_chandas_result_invariants(self, sragdhara, out["sragdhara"])
        self.assertEqual(out["sragdhara"]["meterType"], "samavritta")
        self.assertRegex(out["sragdhara"]["meterName"], METER_REGEX["sragdhara"])
        self.assertEqual(out["sragdhara"]["syllablesPerPada"], [21, 21, 21, 21])
        self.assertTrue(out["sragdhara"]["isValid"])

    def test_f1_t1_samavritta_medium_meters_upendravajra_shalini_bhujangaprayata_vasantatilaka(self) -> None:
        verses = {
            "upendravajra": (
                "त्वमेव माता च पिता त्वमेव\n"
                "त्वमेव बन्धुश्च सखा त्वमेव ।\n"
                "त्वमेव विद्या द्रविणं त्वमेव\n"
                "त्वमेव सर्वं मम देव देव ॥ १ ॥"
            ),
            "shalini": (
                "मार्गे मार्गे शाखिनां रत्नवेदी\n"
                "वेद्यां वेद्यां किन्नरीवृन्दगीतम् ।\n"
                "गीते गीते मञ्जुलालापगोष्ठी\n"
                "गोष्ठ्यां गोष्ठ्यां त्वत्कथा रामचन्द्र ॥ ३ ॥"
            ),
            "bhujangaprayata": (
                "नमामीशमीशाननिर्वाणरूपं\n"
                "विभुं व्यापकं ब्रह्मवेदस्वरूपम् ।\n"
                "निजं निर्गुणं निर्विकल्पं निरीहं\n"
                "चिदाकाशमाकाशवासं भजेऽहम् ॥ १ ॥"
            ),
            "vasantatilaka": (
                "प्रारभ्यते न खलु विघ्नभयेन नीचैः\n"
                "प्रारभ्य विघ्नविहता विरमन्ति मध्याः ।\n"
                "विघ्नैः पुनः पुनरपि प्रतिहन्यमानाः\n"
                "प्रारब्धमुत्तमजना न परित्यजन्ति ॥ १ ॥"
            ),
        }
        out = get_ts_harness().run_js(
            """
            const res = {};
            for (const [k, v] of Object.entries(input)) res[k] = chandas.detectChandas(v);
            console.log(JSON.stringify(res));
            """,
            verses,
        )
        expected = {
            "upendravajra": [11, 11, 11, 11],
            "shalini": [11, 11, 11, 11],
            "bhujangaprayata": [12, 12, 12, 12],
            "vasantatilaka": [14, 14, 14, 14],
        }
        for name, syl in expected.items():
            assert_chandas_result_invariants(self, verses[name], out[name])
            self.assertEqual(out[name]["meterType"], "samavritta")
            self.assertRegex(out[name]["meterName"], METER_REGEX[name])
            self.assertEqual(out[name]["syllablesPerPada"], syl)
            self.assertTrue(out[name]["isValid"])

    def test_f1_t1_samavritta_15_and_17_syllable_meters_malini_shikharini_mandakranta(self) -> None:
        verses = {
            "malini": (
                "सरसिजमनुविद्धं शैवलेनापि रम्यं\n"
                "मलिनमपि हिमांशोर्लक्ष्म लक्ष्मीं तनोति ।\n"
                "इयमधिकमनोज्ञा वल्कलेनापि तन्वी\n"
                "किमिव हि मधुराणां मण्डनं नाकृतीनाम् ॥ १ ॥"
            ),
            "shikharini": (
                "यदा किञ्चिज्ज्ञोऽहं द्विप इव मदान्धः समभवं\n"
                "तदा सर्वज्ञोऽस्मीत्यभवदवलिप्तं मम मनः ।\n"
                "यदा किञ्चित्किञ्चिद्बुधजनसकाशादवगतं\n"
                "तदा मूर्खोऽस्मीति ज्वर इव मदो मे व्यपगतः ॥ १ ॥"
            ),
            "mandakranta": (
                "कश्चित्कान्ताविरहगुरुणा स्वाधिकारात्प्रमत्तः\n"
                "शापेनास्तंगमितमहिमा वर्षभोग्येण भर्तुः ।\n"
                "यक्षश्चक्रे जनकतनयास्नानपुण्योदकेषु\n"
                "स्निग्धच्छायातरुषु वसतिं रामगिर्याश्रमेषु ॥ १ ॥"
            ),
        }
        out = get_ts_harness().run_js(
            """
            const res = {};
            for (const [k, v] of Object.entries(input)) res[k] = chandas.detectChandas(v);
            console.log(JSON.stringify(res));
            """,
            verses,
        )
        for name, syl in (("malini", 15), ("shikharini", 17), ("mandakranta", 17)):
            assert_chandas_result_invariants(self, verses[name], out[name])
            self.assertEqual(out[name]["meterType"], "samavritta")
            self.assertRegex(out[name]["meterName"], METER_REGEX[name])
            self.assertEqual(out[name]["syllablesPerPada"], [syl, syl, syl, syl])
            self.assertTrue(out[name]["isValid"])

    def test_f1_t1_upajati_detection(self) -> None:
        upajati = (
            "उल्लङ्घ्य सिन्धोः सलिलं सलीलं\n"
            "यः शोकवह्निं जनकात्मजायाः ।\n"
            "आदाय तेनैव ददाह लङ्कां\n"
            "नमामि तं प्राञ्जलिराञ्जनेयम् ॥ 11 ॥"
        )
        res = get_ts_harness().run_js("console.log(JSON.stringify(chandas.detectChandas(input)));", upajati)
        assert_chandas_result_invariants(self, upajati, res)
        self.assertRegex(res["meterName"], METER_REGEX["upajati"])
        self.assertEqual(res["syllablesPerPada"], [11, 11, 11, 11])
        self.assertTrue(res["isValid"])
        self.assertEqual(res["recommendedLayout"], "4-line")

    def test_f1_t1_anushtubh_4_pada_and_6_pada_pathya_and_vipula(self) -> None:
        verses = {
            "pathya_4p": "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।\nमामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥ १ ॥",
            "vipula_4p": "तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥",
            "six_pada": (
                "इयं सीता मम सुता सहधर्मचरी तव ।\n"
                "प्रतीच्छ चैनां भद्रं ते पाणिं गृह्णीष्व पाणिना ।\n"
                "पतिव्रता महाभागा छायेवानुगता सदा ॥ 8 ॥"
            ),
        }
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              pathya_4p: chandas.detectChandas(input.pathya_4p),
              vipula_4p: chandas.detectChandas(input.vipula_4p),
              six_pada: chandas.detectChandas(input.six_pada)
            }));
            """,
            verses,
        )
        for key, layout, padas in (
            ("pathya_4p", "2-line", [8, 8, 8, 8]),
            ("vipula_4p", "2-line", [8, 8, 8, 8]),
            ("six_pada", "3-line", [8, 8, 8, 8, 8, 8]),
        ):
            r = out[key]
            assert_chandas_result_invariants(self, verses[key], r)
            self.assertEqual(r["meterType"], "anushtubh")
            self.assertRegex(r["meterName"], METER_REGEX["anushtubh"])
            self.assertEqual(r["syllablesPerPada"], padas)
            self.assertEqual(r["recommendedLayout"], layout)
            self.assertTrue(r["isValid"], f"{key} should be valid Anushtubh, got diagnostics={r['diagnostics']}")

    def test_f1_t1_arya_giti_matra_meter(self) -> None:
        arya = (
            "जयति रघुवंशतिलकः कौसल्याहृदयनन्दनो रामः ।\n"
            "दशवदननिधनकारी दाशरथिः पुण्डरीकाक्षः ॥ 14 ॥"
        )
        res = get_ts_harness().run_js("console.log(JSON.stringify(chandas.detectChandas(input)));", arya)
        assert_chandas_result_invariants(self, arya, res)
        self.assertEqual(res["meterType"], "matra")
        self.assertRegex(res["meterName"], METER_REGEX["arya"])
        self.assertTrue(res["isValid"])

    def test_f1_t1_scan_syllable_spans_exact_utf16_offsets(self) -> None:
        text = "त्वमेव माता च पिता त्वमेव\nत्वमेव बन्धुश्च सखा त्वमेव ।"
        spans = get_ts_harness().run_js("console.log(JSON.stringify(chandas.scanSyllableSpans(input)));", text)
        self.assertEqual(len(spans), 22)
        lines = text.split("\n")
        line0_weights = []
        for s in spans:
            self.assertIn(s["weight"], {"L", "G"})
            self.assertIn(s["lineIndex"], {0, 1})
            line_str = lines[s["lineIndex"]]
            self.assertGreaterEqual(s["charStart"], 0)
            self.assertLess(s["charStart"], s["charEnd"])
            self.assertLessEqual(s["charEnd"], utf16_len(line_str))
            sliced = utf16_slice(line_str, s["charStart"], s["charEnd"])
            self.assertEqual(sliced, s["text"])
            if s["lineIndex"] == 0:
                line0_weights.append(s["weight"])
        # Phonological scansion before pada-end optional guru (padante gurur va)
        self.assertEqual("".join(line0_weights), "LGLGGLLGLGL")

    def test_f1_t1_diagnostics_missing_anusvara_and_unexpected_guru(self) -> None:
        missing_anusvara = (
            "उल्लङ्घ्य सिन्धोः सलिल सलीलं\n"
            "यः शोकवह्निं जनकात्मजायाः ।\n"
            "आदाय तेनैव ददाह लङ्कां\n"
            "नमामि तं प्राञ्जलिराञ्जनेयम् ॥ 11 ॥"
        )
        unexpected_guru = (
            "त्वमेव माता च पीता त्वमेव\n"
            "त्वमेव बन्धुश्च सखा त्वमेव ।\n"
            "त्वमेव विद्या द्रविणं त्वमेव\n"
            "त्वमेव सर्वं मम देव देव ॥ १ ॥"
        )
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              a: chandas.analyzeShloka(input.a),
              b: chandas.analyzeShloka(input.b)
            }));
            """,
            {"a": missing_anusvara, "b": unexpected_guru},
        )
        assert_chandas_result_invariants(self, missing_anusvara, out["a"])
        codes_a = [d for d in out["a"]["diagnostics"] if d["code"] == "MISSING_ANUSVARA_OR_VISARGA"]
        self.assertGreaterEqual(len(codes_a), 1, f"Expected MISSING_ANUSVARA_OR_VISARGA, got {out['a']['diagnostics']}")
        self.assertEqual(codes_a[0]["lineIndex"], 0)
        self.assertFalse(out["a"]["isValid"])

        assert_chandas_result_invariants(self, unexpected_guru, out["b"])
        codes_b = [d for d in out["b"]["diagnostics"] if d["code"] == "UNEXPECTED_GURU_WEIGHT"]
        self.assertGreaterEqual(len(codes_b), 1, f"Expected UNEXPECTED_GURU_WEIGHT, got {out['b']['diagnostics']}")
        self.assertEqual(codes_b[0]["lineIndex"], 0)
        line0 = unexpected_guru.split("\n")[0]
        self.assertIn("पी", utf16_slice(line0, codes_b[0]["charStart"], codes_b[0]["charEnd"]))

    def test_f1_t1_diagnostics_makara_halant_dropped_and_extra_syllable(self) -> None:
        makara = (
            "नमामीशमीशाननिर्वाणरूपं\n"
            "विभुं व्यापकं ब्रह्मवेदस्वरूपम ।\n"
            "निजं निर्गुणं निर्विकल्पं निरीहं\n"
            "चिदाकाशमाकाशवासं भजेऽहम् ॥ १ ॥"
        )
        dropped = (
            "उल्लङ्घ्य सिन्धोः सलिलं सलीलं\n"
            "यः शोकवह्निं जनकात्मजायाः ।\n"
            "आदाय तेनैव ददाह लङ्कां\n"
            "नमामि प्राञ्जलिराञ्जनेयम् ॥ 11 ॥"
        )
        extra = (
            "उल्लङ्घ्य सिन्धोः सलिलं सलीलं\n"
            "यः शोकवह्निं जनकात्मजायाः ।\n"
            "आदाय तेनैव ददाह लङ्कां\n"
            "नमामि तं हि प्राञ्जलिराञ्जनेयम् ॥ 11 ॥"
        )
        out = get_ts_harness().run_js(
            """
            const a = chandas.analyzeShloka(input.makara);
            let fixed = input.makara;
            const mFix = a.diagnostics.find(d => d.code === 'MISSING_TERMINAL_MAKARA_HALANT' && d.autoFix);
            if (mFix) {
              const lines = fixed.split('\\n');
              const l = lines[mFix.autoFix.lineIndex];
              lines[mFix.autoFix.lineIndex] = l.slice(0, mFix.autoFix.charStart) + mFix.autoFix.replacement + l.slice(mFix.autoFix.charEnd);
              fixed = lines.join('\\n');
            }
            console.log(JSON.stringify({
              makara: a,
              makaraFixed: chandas.analyzeShloka(fixed),
              dropped: chandas.analyzeShloka(input.dropped),
              extra: chandas.analyzeShloka(input.extra)
            }));
            """,
            {"makara": makara, "dropped": dropped, "extra": extra},
        )
        assert_chandas_result_invariants(self, makara, out["makara"])
        m_diags = [d for d in out["makara"]["diagnostics"] if d["code"] == "MISSING_TERMINAL_MAKARA_HALANT"]
        self.assertGreaterEqual(len(m_diags), 1)
        self.assertEqual(m_diags[0]["lineIndex"], 1)
        self.assertIsNotNone(m_diags[0].get("autoFix"))
        self.assertTrue(out["makaraFixed"]["isValid"])

        assert_chandas_result_invariants(self, dropped, out["dropped"])
        d_diags = [d for d in out["dropped"]["diagnostics"] if d["code"] == "DROPPED_SYLLABLE"]
        self.assertGreaterEqual(len(d_diags), 1)
        self.assertEqual(d_diags[0]["lineIndex"], 3)
        self.assertEqual(out["dropped"]["syllablesPerPada"][3], 10)

        assert_chandas_result_invariants(self, extra, out["extra"])
        e_diags = [d for d in out["extra"]["diagnostics"] if d["code"] == "EXTRA_SYLLABLE"]
        self.assertGreaterEqual(len(e_diags), 1)
        self.assertEqual(e_diags[0]["lineIndex"], 3)
        self.assertEqual(out["extra"]["syllablesPerPada"][3], 12)

    def test_f1_t1_diagnostics_paninian_sandhi_cadence_and_punctuation(self) -> None:
        anusvara_vowel = (
            "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।\n"
            "न हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        )
        makara_consonant = (
            "धर्मम् चर सदा लोके सत्यम् वद समाहितः ।\n"
            "अहिंसा परमो धर्मो वेदशास्त्रे प्रतिष्ठितः ॥ १ ॥"
        )
        cadence_err = (
            "धर्मक्षेत्रे कुरुक्षेत्रे समवेताः सर्वे जनाः ।\n"
            "मामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥ १ ॥"
        )
        punct_err = (
            "धर्मक्षेत्रे कुरुक्षेत्रे  समवेता युयुत्सवः।\n"
            "मामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय॥ १ ॥"
        )
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              av: chandas.analyzeShloka(input.av),
              mc: chandas.analyzeShloka(input.mc),
              ce: chandas.analyzeShloka(input.ce),
              pe: chandas.analyzeShloka(input.pe)
            }));
            """,
            {"av": anusvara_vowel, "mc": makara_consonant, "ce": cadence_err, "pe": punct_err},
        )
        assert_chandas_result_invariants(self, anusvara_vowel, out["av"])
        av_diags = [d for d in out["av"]["diagnostics"] if d["code"] == "PADANTA_ANUSVARA_BEFORE_VOWEL"]
        self.assertGreaterEqual(len(av_diags), 1)
        self.assertEqual(av_diags[0]["lineIndex"], 0)
        self.assertIn("ं", utf16_slice(anusvara_vowel.split("\n")[0], av_diags[0]["charStart"], av_diags[0]["charEnd"]))
        self.assertIsNotNone(av_diags[0].get("autoFix"))
        self.assertIn("म्", av_diags[0]["autoFix"]["replacement"])

        assert_chandas_result_invariants(self, makara_consonant, out["mc"])
        mc_diags = [d for d in out["mc"]["diagnostics"] if d["code"] == "PADANTA_MAKARA_BEFORE_CONSONANT"]
        self.assertGreaterEqual(len(mc_diags), 1)
        self.assertEqual(mc_diags[0]["lineIndex"], 0)
        self.assertIn("म्", utf16_slice(makara_consonant.split("\n")[0], mc_diags[0]["charStart"], mc_diags[0]["charEnd"]))
        self.assertIsNotNone(mc_diags[0].get("autoFix"))
        self.assertIn("ं", mc_diags[0]["autoFix"]["replacement"])

        assert_chandas_result_invariants(self, cadence_err, out["ce"])
        ce_diags = [d for d in out["ce"]["diagnostics"] if d["code"] == "ANUSHTUBH_CADENCE_ERROR"]
        self.assertGreaterEqual(len(ce_diags), 1)
        self.assertFalse(out["ce"]["isValid"])

        assert_chandas_result_invariants(self, punct_err, out["pe"])
        pe_diags = [d for d in out["pe"]["diagnostics"] if d["code"] == "PUNCTUATION_OR_SPACING_ERROR"]
        self.assertGreaterEqual(len(pe_diags), 1)

    # --- F2: Meter-Aware Shloka Formatting (6 tests) ---

    def test_f2_t1_preformatted_mangala_1_to_17_unchanged(self) -> None:
        mangala = load_json("content/ramayana/mangala_shloka.json")
        texts = [v["text"] for v in mangala["verses"]]
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              norm: input.map(t => fmt.normalizeShloka(t)),
              lines: input.map(t => fmt.formatShlokaLines(t))
            }));
            """,
            texts,
        )
        for i, orig in enumerate(texts):
            self.assertEqual(out["norm"][i], orig.strip(), f"Mangala #{i+1} altered by normalizeShloka")
            if i < 16:
                self.assertEqual(len(out["lines"][i]), 2, f"Mangala #{i+1} must remain 2 lines")

    def test_f2_t1_preformatted_shlok_mala_2l_3l_4l_counts_preserved(self) -> None:
        m1 = {s["id"]: s["sanskrit"] for s in load_json("content/shlok_mala/shlok_mala_1.json")["shlokas"]}
        m3 = {s["id"]: s["sanskrit"] for s in load_json("content/shlok_mala/shlok_mala_3.json")["shlokas"]}
        m4 = {s["id"]: s["sanskrit"] for s in load_json("content/shlok_mala/shlok_mala_4.json")["shlokas"]}
        samples = [
            (m1["SH_S1"], 2),
            (m1["SH_S8"], 3),
            (m1["SH_S48"], 4),
            (m3["gita-shlok-11"], 4),
            (m4["makaranda-shlok-1"], 4),
        ]
        out = get_ts_harness().run_js(
            "console.log(JSON.stringify(input.map(s => fmt.formatShlokaLines(s))));",
            [s[0] for s in samples],
        )
        for idx, (raw, expected_len) in enumerate(samples):
            self.assertEqual(len(out[idx]), expected_len)
            self.assertEqual(out[idx], raw.split("\n"))

    def test_f2_t1_single_line_anushtubh_auto_splits_into_2_lines(self) -> None:
        single = "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः । मामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥ १ ॥"
        lines = get_ts_harness().run_js("console.log(JSON.stringify(fmt.formatShlokaLines(input)));", single)
        self.assertEqual(len(lines), 2)
        self.assertTrue(lines[0].endswith("।"))
        self.assertTrue(lines[1].endswith("॥ १ ॥"))

    def test_f2_t1_single_line_6_pada_and_samavritta_auto_split_into_3_and_4_lines(self) -> None:
        six_pada_single = (
            "इयं सीता मम सुता सहधर्मचरी तव । "
            "प्रतीच्छ चैनां भद्रं ते पाणिं गृह्णीष्व पाणिना । "
            "पतिव्रता महाभागा छायेवानुगता सदा ॥ 8 ॥"
        )
        vasanta_single = (
            "प्रारभ्यते न खलु विघ्नभयेन नीचैः "
            "प्रारभ्य विघ्नविहता विरमन्ति मध्याः । "
            "विघ्नैः पुनः पुनरपि प्रतिहन्यमानाः "
            "प्रारब्धमुत्तमजना न परित्यजन्ति ॥ १ ॥"
        )
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              six: fmt.formatShlokaLines(input.six),
              vas: fmt.formatShlokaLines(input.vas)
            }));
            """,
            {"six": six_pada_single, "vas": vasanta_single},
        )
        self.assertEqual(len(out["six"]), 3)
        self.assertEqual(len(out["vas"]), 4)
        self.assertTrue(out["vas"][1].endswith("।"))
        self.assertTrue(out["vas"][3].endswith("॥ १ ॥"))

    def test_f2_t1_force_meter_reflow_splits_2_line_longer_meter_into_4_lines(self) -> None:
        mangala_1 = load_json("content/ramayana/mangala_shloka.json")["verses"][0]["text"]
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              defaultLines: fmt.formatShlokaLines(input),
              reflowLines: fmt.formatShlokaLines(input, { forceMeterReflow: true })
            }));
            """,
            mangala_1,
        )
        self.assertEqual(len(out["defaultLines"]), 2)
        self.assertEqual(len(out["reflowLines"]), 4)
        self.assertTrue(out["reflowLines"][1].endswith("।"))
        self.assertTrue(out["reflowLines"][3].endswith("॥ 1 ॥"))

    def test_f2_t1_format_shloka_with_meter_contract_and_meter_class(self) -> None:
        samples = {
            "standard": "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।\nमामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥ १ ॥",
            "medium": (
                "प्रारभ्यते न खलु विघ्नभयेन नीचैः\n"
                "प्रारभ्य विघ्नविहता विरमन्ति मध्याः ।\n"
                "विघ्नैः पुनः पुनरपि प्रतिहन्यमानाः\n"
                "प्रारब्धमुत्तमजना न परित्यजन्ति ॥ १ ॥"
            ),
            "long": (
                "श्रीमद्राघवपादपद्मयुगलं पद्मार्चितं पद्मया\n"
                "पद्मस्थेन तु पद्मजेन विनुतं पद्माश्रयस्याप्तये ।\n"
                "यद्वेदैश्च नुतं सुखैकनिलयं सर्वाश्रयं निष्क्रियं\n"
                "शश्वच्छङ्करशङ्करं मुहुरहो सन्नौमि तल्लब्धये ॥ 1 ॥"
            ),
        }
        out = get_ts_harness().run_js(
            """
            const res = {};
            for (const [k, v] of Object.entries(input)) {
              const r = fmt.formatShlokaWithMeter(v);
              res[k] = { r, expectedClass: fmt.getShlokaMeterClass(r.lines) };
            }
            console.log(JSON.stringify(res));
            """,
            samples,
        )
        expected_class = {
            "standard": "shloka-meter-standard",
            "medium": "shloka-meter-medium",
            "long": "shloka-meter-long",
        }
        for key, cls_name in expected_class.items():
            entry = out[key]
            r = entry["r"]
            for field in ("lines", "meter", "meterClass"):
                self.assertIn(field, r)
            self.assertEqual(r["meterClass"], entry["expectedClass"])
            self.assertEqual(r["meterClass"], cls_name)
            assert_chandas_result_invariants(self, samples[key], r["meter"])

    # --- F3: Standalone Strict TypeScript & Compilation Contract (5 tests) ---

    def test_f3_t1_strict_tsc_chandas_detector_standalone(self) -> None:
        self.assertTrue(os.path.isfile(CHANDAS_TS), f"Missing {CHANDAS_TS}")
        res = subprocess.run(
            [
                "npx",
                "tsc",
                CHANDAS_TS,
                "--target",
                "es2020",
                "--module",
                "commonjs",
                "--strict",
                "--noEmit",
                "--skipLibCheck",
            ],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.assertEqual(res.returncode, 0, f"tsc failed:\n{res.stdout}\n{res.stderr}")

    def test_f3_t1_strict_tsc_format_shloka_with_relative_import(self) -> None:
        self.assertTrue(os.path.isfile(CHANDAS_TS), f"Missing {CHANDAS_TS}")
        res = subprocess.run(
            [
                "npx",
                "tsc",
                FORMAT_TS,
                "--target",
                "es2020",
                "--module",
                "commonjs",
                "--strict",
                "--noEmit",
                "--skipLibCheck",
            ],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.assertEqual(res.returncode, 0, f"tsc failed:\n{res.stdout}\n{res.stderr}")

    def test_f3_t1_zero_path_aliases_any_or_ts_ignore(self) -> None:
        self.assertTrue(os.path.isfile(CHANDAS_TS), f"Missing {CHANDAS_TS}")
        with open(CHANDAS_TS, "r", encoding="utf-8") as f:
            chandas_src = f.read()
        with open(FORMAT_TS, "r", encoding="utf-8") as f:
            format_src = f.read()

        self.assertNotRegex(chandas_src, r"@ts-ignore|@ts-expect-error|@ts-nocheck")
        strip_comments = lambda s: re.sub(r"/\*[\s\S]*?\*/|//[^\n]*", "", s)
        chandas_code = strip_comments(chandas_src)
        format_code = strip_comments(format_src)
        self.assertNotRegex(
            chandas_code,
            r"""(?:from|import|require)\s*(?:\(\s*)?['"]@/""",
            "chandasDetector.ts must not use @/ path aliases",
        )
        self.assertNotRegex(
            format_code,
            r"""(?:from|import|require)\s*(?:\(\s*)?['"]@/""",
            "formatShloka.ts must not use @/ path aliases",
        )
        self.assertNotRegex(chandas_code, r":\s*any\b|\bas\s+any\b|<any>")

    def test_f3_t1_public_interface_exports_runtime_presence(self) -> None:
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              chandasExports: Object.keys(chandas).filter(k => typeof chandas[k] === 'function'),
              formatExports: Object.keys(fmt).filter(k => typeof fmt[k] === 'function')
            }));
            """
        )
        for fn in ("scanSyllableSpans", "detectChandas", "analyzeShloka"):
            self.assertIn(fn, out["chandasExports"])
        for fn in ("formatShlokaLines", "normalizeShloka", "getShlokaMeterClass", "formatShlokaWithMeter"):
            self.assertIn(fn, out["formatExports"])

    def test_f3_t1_existing_unit_suites_regression_compatibility(self) -> None:
        self.assertTrue(os.path.isfile(CHANDAS_TS), f"Missing {CHANDAS_TS}")
        with open(FORMAT_TS, "r", encoding="utf-8") as f:
            format_src = f.read()
        self.assertIn("chandasDetector", format_src)
        res = subprocess.run(
            ["python3", "tests/test_shloka_formatting.py"],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(res.returncode, 0, f"test_shloka_formatting.py failed:\n{res.stdout}\n{res.stderr}")

    # --- F4: Accessible Diagnostic Card Component (5 tests) ---

    def test_f4_t1_plain_mode_preserves_shloka_container_and_pure_text_lines(self) -> None:
        buggy = (
            "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।\n"
            "न हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        )
        html = get_ssr_harness().render_card({"text": buggy, "proofreadMode": False})
        soup = BeautifulSoup(html, "lxml")
        self.assertIsNotNone(soup.select_one(".shloka-container"))
        lines = soup.select(".shloka-line")
        self.assertEqual(len(lines), 2)
        for el in lines:
            self.assertEqual(len(el.find_all()), 0, "Plain mode .shloka-line must contain pure text only")
        self.assertEqual(len(soup.find_all("mark")), 0)
        self.assertEqual(len(soup.find_all("button")), 0)

    def test_f4_t1_proofread_mode_valid_verse_shows_meter_badge_syllables_and_shuddham(self) -> None:
        valid = (
            "त्वमेव माता च पिता त्वमेव\n"
            "त्वमेव बन्धुश्च सखा त्वमेव ।\n"
            "त्वमेव विद्या द्रविणं त्वमेव\n"
            "त्वमेव सर्वं मम देव देव ॥ १ ॥"
        )
        html = get_ssr_harness().render_card({"text": valid, "proofreadMode": True})
        soup = BeautifulSoup(html, "lxml")
        text = soup.get_text(" ", strip=True)
        self.assertRegex(text, METER_REGEX["upendravajra"])
        self.assertIn("11", text)
        self.assertRegex(text, r"छन्दः\s*शुद्धम्")
        self.assertEqual(len(soup.select(".shloka-line mark")), 0)

    def test_f4_t1_proofread_mode_buggy_verse_renders_mark_spans_hindi_panel_and_autofix_button(self) -> None:
        buggy = (
            "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।\n"
            "न हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        )
        html = get_ssr_harness().render_card({"text": buggy, "proofreadMode": True}, with_on_apply_fix=True)
        soup = BeautifulSoup(html, "lxml")
        marks = soup.select(".shloka-line mark")
        self.assertGreaterEqual(len(marks), 1, "Expected <mark> highlight inside .shloka-line")
        self.assertTrue(any("ं" in m.get_text() for m in marks))

        # Diagnostic panel outside .shloka-line must contain Hindi text and an Auto-Fix button
        for el in soup.select(".shloka-line"):
            self.assertNotIn("प्रूफरीड", el.get_text())
        full_text = soup.get_text(" ", strip=True)
        self.assertRegex(full_text, DEVANAGARI_RE)
        fix_btns = [
            b for b in soup.find_all("button")
            if re.search(r"auto.?fix|fix|सुधार|ठीक", b.get_text(" ", strip=True) + " " + (b.get("aria-label") or ""), re.I)
        ]
        self.assertGreaterEqual(len(fix_btns), 1, "Expected accessible Auto-Fix button in proofread mode")

    def test_f4_t1_collapsible_prastara_inspector_and_aria_attributes(self) -> None:
        valid = (
            "त्वमेव माता च पिता त्वमेव\n"
            "त्वमेव बन्धुश्च सखा त्वमेव ।\n"
            "त्वमेव विद्या द्रविणं त्वमेव\n"
            "त्वमेव सर्वं मम देव देव ॥ १ ॥"
        )
        html = get_ssr_harness().render_card({"text": valid, "proofreadMode": True})
        soup = BeautifulSoup(html, "lxml")
        prastara_btns = [
            b for b in soup.find_all("button")
            if b.has_attr("aria-expanded")
            and re.search(r"prastara|प्रस्तार|लघु|गुरु|matra|मात्रा", b.get_text(" ", strip=True) + " " + (b.get("aria-label") or ""), re.I)
        ]
        self.assertGreaterEqual(len(prastara_btns), 1, "Expected collapsible Prastara toggle with aria-expanded")
        self.assertIn(prastara_btns[0]["aria-expanded"], ("false", "true"))

    def test_f4_t1_wcag_aa_accessibility_landmarks_and_button_labels(self) -> None:
        buggy = (
            "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।\n"
            "न हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        )
        html = get_ssr_harness().render_card({"text": buggy, "proofreadMode": True}, with_on_apply_fix=True)
        soup = BeautifulSoup(html, "lxml")
        btns = soup.find_all("button")
        self.assertGreaterEqual(len(btns), 1)
        for b in btns:
            self.assertEqual(b.get("type"), "button", f"Button missing type='button': {b}")
            acc_name = (b.get_text(" ", strip=True) or b.get("aria-label") or b.get("title") or "").strip()
            self.assertTrue(len(acc_name) > 0, f"Button missing accessible name: {b}")
            self.assertIsNone(b.find("button"), "Nested <button> inside <button> is invalid")
            self.assertIsNone(b.find("a"), "Nested <a> inside <button> is invalid")

    # --- F5: Book Reader Integration & Proofread Mode (5 tests) ---

    def test_f5_t1_static_html_general_reader_invariant_across_all_books(self) -> None:
        routes = [
            "out/books/ramayana/index.html",
            "out/books/ramayana/balakanda/sarga-1/index.html",
            "out/books/shlok-mala/1/index.html",
            "out/books/shlok-mala/2/index.html",
            "out/books/shlok-mala/3/index.html",
            "out/books/shlok-mala/4/index.html",
        ]
        for rel in routes:
            path = os.path.join(REPO_ROOT, rel)
            self.assertTrue(os.path.isfile(path), f"Missing {rel}")
            with open(path, "r", encoding="utf-8") as f:
                html = f.read()
            soup = BeautifulSoup(html, "lxml")
            lines = soup.select(".shloka-line")
            self.assertGreater(len(lines), 0, f"No .shloka-line in {rel}")
            for line in lines:
                self.assertEqual(len(line.find_all()), 0, f"Nested tags inside .shloka-line in {rel}")
            self.assertEqual(len(soup.select(".shloka-line mark")), 0, f"Unexpected <mark> in default static HTML {rel}")
            # Confirm proofread control or rebuild has been wired (fails pre-M2 if missing)
            has_proofread_btn = any(
                re.search(
                    r"proofread|प्रूफरीड|छन्दः.*परीक्षण|शुद्धि",
                    b.get_text(" ", strip=True) + " " + (b.get("aria-label") or "") + " " + (b.get("title") or ""),
                    re.I,
                )
                for b in soup.find_all("button")
            )
            self.assertTrue(
                has_proofread_btn,
                f"Proofread Mode toggle button missing from static export {rel}",
            )

    def test_f5_t1_proofread_query_param_activates_on_ramayana_gateway(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/ramayana/?proofread=1", clear_storage=True)
        snap = browser_get_proofread_snapshot(chrome)
        self.assertGreaterEqual(snap["meterMatches"], 10, f"Expected Chandas badges on Ramayana ?proofread=1, got {snap}")
        self.assertGreaterEqual(snap["shuddhamCount"], 5, f"Expected छन्दः शुद्धम् badges on ?proofread=1, got {snap}")
        self.assertEqual(chrome.get_errors(), [])

    def test_f5_t1_proofread_toggle_on_sarga_reader_normal_and_focus_mode(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/ramayana/balakanda/sarga-1/", clear_storage=True)
        before = browser_get_proofread_snapshot(chrome)
        self.assertEqual(before["shuddhamCount"], 0)
        self.assertEqual(before["marksInLines"], 0)

        browser_click_proofread_toggle(chrome)
        after = browser_get_proofread_snapshot(chrome)
        self.assertGreater(after["shuddhamCount"] + after["meterMatches"], 0, "Proofread toggle did not activate diagnostics")

        # Enter Focus Mode and verify Proofread state persists inside Focus overlay
        entered = chrome.evaluate(
            """
            (() => {
              const btn = document.querySelector('button[aria-label="Toggle focus reading mode"]');
              if (!btn) return false;
              btn.click();
              return true;
            })()
            """
        )
        self.assertTrue(entered, "Focus Mode button missing")
        chrome.evaluate("new Promise(r => setTimeout(r, 200))", await_promise=True)
        focus_snap = browser_get_proofread_snapshot(chrome)
        self.assertGreater(focus_snap["shuddhamCount"] + focus_snap["meterMatches"], 0)

        # Exit Focus Mode via Escape
        chrome.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))")
        self.assertEqual(chrome.get_errors(), [])

    def test_f5_t1_proofread_toggle_on_shlok_mala_reader(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/shlok-mala/1/", clear_storage=True)
        off_snap = browser_get_proofread_snapshot(chrome)
        self.assertEqual(off_snap["marksInLines"], 0)
        browser_click_proofread_toggle(chrome)
        on_snap = browser_get_proofread_snapshot(chrome)
        self.assertGreater(on_snap["meterMatches"], 0)

        chrome.navigate(f"{server.base_url}/books/shlok-mala/4/?proofread=1", clear_storage=True)
        m4_snap = browser_get_proofread_snapshot(chrome)
        self.assertGreater(m4_snap["meterMatches"], 10)
        self.assertGreaterEqual(m4_snap["prastaraButtons"], 1)
        self.assertEqual(chrome.get_errors(), [])

    def test_f5_t1_autofix_session_only_no_localstorage_or_reload_persistence(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/shlok-mala/4/?proofread=1", clear_storage=True)
        pre_keys = chrome.evaluate("Object.keys(localStorage)")
        snap = browser_get_proofread_snapshot(chrome)
        self.assertGreaterEqual(snap["autoFixButtons"], 1, "Expected at least one Auto-Fix button on Shlok Mala 4 ?proofread=1")

        result = chrome.evaluate(
            """
            (() => {
              const btn = Array.from(document.querySelectorAll('button')).find(b => {
                if (b.disabled) return false;
                const lbl = [b.innerText, b.getAttribute('aria-label'), b.getAttribute('title')].filter(Boolean).join(' ');
                return /auto.?fix|सुधार|ठीक/i.test(lbl);
              });
              if (!btn) return null;
              const article = btn.closest('article') || btn.parentElement;
              const beforeText = article ? article.innerText : '';
              btn.click();
              return { beforeText, id: article ? article.id : '' };
            })()
            """
        )
        self.assertIsNotNone(result)
        chrome.evaluate("new Promise(r => setTimeout(r, 150))", await_promise=True)
        post_keys = chrome.evaluate("Object.keys(localStorage)")
        self.assertEqual(
            [
                k
                for k in post_keys
                if k not in pre_keys and ("proof" in k.lower() or "fix" in k.lower() or "shloka" in k.lower())
            ],
            [],
            f"Auto-Fix must not persist to localStorage: {post_keys}",
        )
        after_text = chrome.evaluate(
            f"document.getElementById({json.dumps(result['id'])})?.innerText || ''"
        )
        self.assertNotEqual(after_text, result["beforeText"], "Auto-Fix click did not update session DOM")

        chrome.reload()
        reloaded_text = chrome.evaluate(
            f"document.getElementById({json.dumps(result['id'])})?.innerText || ''"
        )
        self.assertEqual(reloaded_text, result["beforeText"], "Auto-Fix must reset after page reload")

    # --- F6: Campus Dinacharya & Landmarks (5 tests) ---

    def test_f6_t1_single_main_content_landmark_no_nested_main(self) -> None:
        campus_html = os.path.join(OUT_DIR, "campus", "index.html")
        self.assertTrue(os.path.isfile(campus_html), f"Missing {campus_html}")
        with open(campus_html, "r", encoding="utf-8") as f:
            soup = BeautifulSoup(f.read(), "lxml")
        mains = soup.find_all("main")
        self.assertEqual(len(mains), 1, f"Expected exactly 1 <main>, found {len(mains)}")
        self.assertEqual(mains[0].get("id"), "main-content")
        self.assertEqual(len(mains[0].find_all("main")), 0)

    def test_f6_t1_all_18_dinacharya_items_in_chronological_ol_with_time_tags(self) -> None:
        with open(os.path.join(OUT_DIR, "campus", "index.html"), "r", encoding="utf-8") as f:
            soup = BeautifulSoup(f.read(), "lxml")
        section = soup.find("section", attrs={"aria-labelledby": "dinacharya-heading"})
        self.assertIsNotNone(section, "Missing Dinacharya section")
        ol = section.find("ol")
        self.assertIsNotNone(ol, "Missing <ol> inside Dinacharya section")
        items = ol.find_all("li", recursive=False)
        self.assertEqual(len(items), 18, f"Expected 18 Dinacharya items, found {len(items)}")

        expected_keywords = [
            ("4:45 AM – 5:30 AM", "Prabodhah"),
            ("5:30 AM – 6:00 AM", "Yoga"),
            ("6:00 AM – 7:00 AM", "Pratah Sandhya"),
            ("7:00 AM – 8:00 AM", "Devapuja"),
            ("8:00 AM – 8:30 AM", "Pratarashah"),
            ("8:30 AM – 10:00 AM", "Morning Veda Patha"),
            ("10:00 AM – 10:15 AM", "Kshiraprashanam"),
            ("10:15 AM – 11:30 AM", "Veda Patha & Svadhyaya"),
            ("11:30 AM – 12:00 PM", "Madhyahna Sandhya"),
            ("12:00 PM – 1:00 PM", "Madhyahna Bhojanam"),
            ("1:00 PM – 4:00 PM", "Afternoon Veda Patha & Shastra Adhyayana"),
            ("4:00 PM – 4:30 PM", "Alpaharah"),
            ("4:30 PM – 5:30 PM", "Krida & Vyayama"),
            ("5:30 PM – 6:30 PM", "Sayam Sandhya"),
            ("6:30 PM – 7:30 PM", "Sayam Puja"),
            ("7:30 PM – 8:30 PM", "Samskrita Kaksha"),
            ("8:30 PM – 9:30 PM", "Ratribhojanam"),
            ("9:30 PM – 4:45 AM", "Nidra"),
        ]
        for li, (time_slot, title_kw) in zip(items, expected_keywords):
            t_tag = li.find("time")
            self.assertIsNotNone(t_tag, f"Missing <time> in {li}")
            self.assertEqual(t_tag.get_text(strip=True), time_slot)
            self.assertIn(title_kw, li.get_text(" ", strip=True))

    def test_f6_t1_all_6_facilities_rendered_in_facilities_section(self) -> None:
        with open(os.path.join(OUT_DIR, "campus", "index.html"), "r", encoding="utf-8") as f:
            soup = BeautifulSoup(f.read(), "lxml")
        section = soup.find("section", attrs={"aria-labelledby": "facilities-heading"})
        self.assertIsNotNone(section, "Missing facilities section")
        articles = section.find_all("article")
        self.assertEqual(len(articles), 6)
        titles = [a.find("h3").get_text(strip=True) for a in articles]
        self.assertEqual(
            titles,
            [
                "Residential Quarters",
                "Learning Halls (Shalas)",
                "Meditation & Yajnashala",
                "Organic Herb Gardens",
                "Sattvic Kitchen",
                "Ancient Library (Granthalaya)",
            ],
        )

    def test_f6_t1_semantic_section_headings_and_aria_labelledby_wiring(self) -> None:
        with open(os.path.join(OUT_DIR, "campus", "index.html"), "r", encoding="utf-8") as f:
            soup = BeautifulSoup(f.read(), "lxml")
        h1s = soup.find_all("h1")
        self.assertEqual(len(h1s), 1)
        self.assertEqual(h1s[0].get_text(strip=True), "Our Sacred Learning Space")
        sections = soup.find_all("section")
        self.assertEqual(len(sections), 4)
        expected_ids = [
            "vastu-harmony-heading",
            "facilities-heading",
            "dinacharya-heading",
            "visiting-heading",
        ]
        for sec, hid in zip(sections, expected_ids):
            self.assertEqual(sec.get("aria-labelledby"), hid)
            self.assertIsNotNone(soup.find(id=hid), f"Heading id={hid} missing")

    def test_f6_t1_campus_typescript_interfaces_and_strict_compile(self) -> None:
        self.assertTrue(os.path.isfile(CAMPUS_TSX))
        with open(CAMPUS_TSX, "r", encoding="utf-8") as f:
            src = f.read()
        self.assertRegex(src, r"interface\s+FacilityItem\b")
        self.assertRegex(src, r"interface\s+DinacharyaItem\b")
        self.assertRegex(src, r"const\s+FACILITIES:\s*readonly\s+FacilityItem\[\]")
        self.assertRegex(src, r"const\s+DINACHARYA:\s*readonly\s+DinacharyaItem\[\]")
        self.assertNotRegex(src, r":\s*any\b|@ts-ignore")

        tmp = tempfile.mkdtemp(prefix="gurukulam_e2e_campus_tsc_")
        try:
            tsconfig = {
                "compilerOptions": {
                    "target": "es2020",
                    "module": "esnext",
                    "moduleResolution": "bundler",
                    "jsx": "preserve",
                    "strict": True,
                    "noEmit": True,
                    "skipLibCheck": True,
                    "esModuleInterop": True,
                    "baseUrl": REPO_ROOT,
                    "paths": {"@/*": ["src/*"]},
                },
                "files": [
                    os.path.join(REPO_ROOT, "next-env.d.ts"),
                    CAMPUS_TSX,
                ],
            }
            cfg_path = os.path.join(tmp, "tsconfig.json")
            with open(cfg_path, "w", encoding="utf-8") as f:
                json.dump(tsconfig, f)
            res = subprocess.run(
                ["npx", "tsc", "-p", cfg_path],
                cwd=REPO_ROOT,
                capture_output=True,
                text=True,
                timeout=30,
            )
            self.assertEqual(res.returncode, 0, f"Campus TS strict check failed:\n{res.stdout}\n{res.stderr}")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


# ===========================================================================
# TIER 2: BOUNDARY & CORNER CASES (31 tests across F1–F6)
# ===========================================================================


class TestTier2Boundaries(unittest.TestCase):
    # --- F1 Boundaries (6 tests) ---

    def test_f1_t2_empty_whitespace_and_punctuation_only(self) -> None:
        inputs = ["", "   \n\t  ", "। ॥ १ ॥"]
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify(input.map(t => ({
              spans: chandas.scanSyllableSpans(t),
              res: chandas.detectChandas(t)
            }))));
            """,
            inputs,
        )
        for txt, item in zip(inputs, out):
            self.assertEqual(item["spans"], [])
            assert_chandas_result_invariants(self, txt, item["res"])
            self.assertIn(item["res"]["meterType"], {"unknown", "prose"})
            self.assertEqual(item["res"]["diagnostics"], [])

    def test_f1_t2_non_devanagari_english_and_numerals_only(self) -> None:
        inputs = ["12345", "Ramayana Balakanda Sarga 1", "dharma-ksetre kuru-ksetre"]
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify(input.map(t => ({
              spans: chandas.scanSyllableSpans(t),
              res: chandas.detectChandas(t)
            }))));
            """,
            inputs,
        )
        for txt, item in zip(inputs, out):
            self.assertEqual(item["spans"], [])
            assert_chandas_result_invariants(self, txt, item["res"])
            self.assertIn(item["res"]["meterType"], {"unknown", "prose"})
            self.assertFalse(item["res"]["isValid"])

    def test_f1_t2_long_sanskrit_prose_classified_as_prose(self) -> None:
        mangala_17 = load_json("content/ramayana/mangala_shloka.json")["verses"][16]["text"]
        res = get_ts_harness().run_js("console.log(JSON.stringify(chandas.analyzeShloka(input)));", mangala_17)
        assert_chandas_result_invariants(self, mangala_17, res)
        self.assertEqual(res["meterType"], "prose")
        self.assertEqual(res["recommendedLayout"], "prose")
        self.assertEqual(res["diagnostics"], [])

    def test_f1_t2_ambiguous_or_corrupt_mixed_line_counts_and_trailing_newlines(self) -> None:
        corrupt = "\n\nत्वमेव माता च पिता त्वमेव\n\n\nत्वमेव बन्धुश्च सखा त्वमेव ।\n\n"
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              spans: chandas.scanSyllableSpans(input),
              res: chandas.analyzeShloka(input)
            }));
            """,
            corrupt,
        )
        lines = corrupt.split("\n")
        for s in out["spans"]:
            self.assertGreaterEqual(s["lineIndex"], 0)
            self.assertLess(s["lineIndex"], len(lines))
            self.assertLessEqual(s["charEnd"], utf16_len(lines[s["lineIndex"]]))
        assert_chandas_result_invariants(self, corrupt, out["res"])

    def test_f1_t2_padanta_makara_before_danda_or_vowel_is_not_flagged(self) -> None:
        valid_makara = (
            "विद्या ददाति विनयं विनयाद्याति पात्रताम् ।\n"
            "पात्रत्वाद्धनमाप्नोति धनाद्धर्मं ततः सुखम् ॥ १ ॥"
        )
        valid_vowel_follow = (
            "सत्यम् एव वदाम्यहं धर्मं चर सदा नरः ।\n"
            "न हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        )
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              a: chandas.analyzeShloka(input.a),
              b: chandas.analyzeShloka(input.b)
            }));
            """,
            {"a": valid_makara, "b": valid_vowel_follow},
        )
        for key in ("a", "b"):
            codes = [d["code"] for d in out[key]["diagnostics"]]
            self.assertNotIn("PADANTA_MAKARA_BEFORE_CONSONANT", codes)
            self.assertNotIn("PADANTA_ANUSVARA_BEFORE_VOWEL", codes)

    def test_f1_t2_nukta_avagraha_candrabindu_and_surrogate_safe_utf16_indices(self) -> None:
        gita_avagraha = (
            "नैनं छिन्दन्ति शस्त्राणि नैनं दहति पावकः ।\n"
            "न चैनं क्लेदयन्त्यापो न शोषयति मारुतः ॥ २-२३ ॥"
        )
        candrabindu_phrase = "प्रभुर्वरदः सोऽयं माँ रक्षति सदा"
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              gita: chandas.scanSyllableSpans(input.gita),
              gitaRes: chandas.detectChandas(input.gita),
              cb: chandas.scanSyllableSpans(input.cb)
            }));
            """,
            {"gita": gita_avagraha, "cb": candrabindu_phrase},
        )
        assert_chandas_result_invariants(self, gita_avagraha, out["gitaRes"])
        self.assertEqual(out["gitaRes"]["syllablesPerPada"], [8, 8, 8, 8])
        for s in out["cb"]:
            self.assertNotEqual(s["text"].strip(), "ऽ", "Avagraha must not create a phantom syllable")
            self.assertEqual(utf16_slice(candrabindu_phrase, s["charStart"], s["charEnd"]), s["text"])

    # --- F2 Boundaries (5 tests) ---

    def test_f2_t2_empty_and_whitespace_only_input(self) -> None:
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              emptyLines: fmt.formatShlokaLines(""),
              wsLines: fmt.formatShlokaLines("   \\n\\r\\n   "),
              emptyNorm: fmt.normalizeShloka(""),
              emptyClass: fmt.getShlokaMeterClass([]),
              emptyWithMeter: fmt.formatShlokaWithMeter("")
            }));
            """
        )
        self.assertEqual(out["emptyLines"], [])
        self.assertEqual(out["wsLines"], [])
        self.assertEqual(out["emptyNorm"], "")
        self.assertEqual(out["emptyClass"], "shloka-meter-standard")
        self.assertEqual(out["emptyWithMeter"]["lines"], [])
        self.assertEqual(out["emptyWithMeter"]["meterClass"], "shloka-meter-standard")

    def test_f2_t2_prose_bypass_even_with_force_meter_reflow(self) -> None:
        mangala_17 = load_json("content/ramayana/mangala_shloka.json")["verses"][16]["text"]
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              defaultLines: fmt.formatShlokaLines(input),
              reflow: fmt.formatShlokaWithMeter(input, { forceMeterReflow: true })
            }));
            """,
            mangala_17,
        )
        self.assertEqual(out["reflow"]["lines"], out["defaultLines"])
        self.assertEqual(out["reflow"]["meter"]["meterType"], "prose")
        self.assertEqual(out["reflow"]["meter"]["recommendedLayout"], "prose")

    def test_f2_t2_crlf_and_orphaned_danda_verse_number_merging(self) -> None:
        s1 = "सुराश्च सर्वे संहृष्टा विश्वामित्रमथाब्रुवन्।\r\n।\r\nमुने कौशिक भद्रं ते सेन्द्राः सर्वे मरुद्गणाः ॥ 1.26.28॥"
        s2 = "धर्मात्मा ॥\r\n १३ ॥"
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              s1: fmt.formatShlokaLines(input.s1),
              s2: fmt.formatShlokaLines(input.s2)
            }));
            """,
            {"s1": s1, "s2": s2},
        )
        self.assertEqual(len(out["s1"]), 2)
        self.assertEqual(out["s2"], ["धर्मात्मा ॥ १३ ॥"])

    def test_f2_t2_single_line_unrecognized_short_fragment_does_not_crash(self) -> None:
        frag = "रामः वनं गच्छति"
        lines = get_ts_harness().run_js("console.log(JSON.stringify(fmt.formatShlokaLines(input)));", frag)
        self.assertEqual(lines, [frag])

    def test_f2_t2_idempotency_of_normalize_and_format_with_meter(self) -> None:
        single_vasanta = (
            "प्रारभ्यते न खलु विघ्नभयेन नीचैः "
            "प्रारभ्य विघ्नविहता विरमन्ति मध्याः । "
            "विघ्नैः पुनः पुनरपि प्रतिहन्यमानाः "
            "प्रारब्धमुत्तमजना न परित्यजन्ति ॥ १ ॥"
        )
        out = get_ts_harness().run_js(
            """
            const pass1 = fmt.formatShlokaWithMeter(input);
            const pass2 = fmt.formatShlokaWithMeter(pass1.lines.join('\\n'));
            console.log(JSON.stringify({ pass1, pass2 }));
            """,
            single_vasanta,
        )
        self.assertEqual(out["pass1"]["lines"], out["pass2"]["lines"])
        self.assertEqual(out["pass1"]["meterClass"], out["pass2"]["meterClass"])

    # --- F3 Boundaries (5 tests) ---

    def test_f3_t2_strict_no_implicit_any_or_strict_null_checks_failure(self) -> None:
        self.assertTrue(os.path.isfile(CHANDAS_TS), f"Missing {CHANDAS_TS}")
        res = subprocess.run(
            [
                "npx",
                "tsc",
                CHANDAS_TS,
                FORMAT_TS,
                "--target",
                "es2020",
                "--module",
                "commonjs",
                "--strict",
                "--noImplicitAny",
                "--strictNullChecks",
                "--noUnusedLocals",
                "--noUnusedParameters",
                "--noEmit",
                "--skipLibCheck",
            ],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.assertEqual(res.returncode, 0, f"Strict flags failed:\n{res.stdout}\n{res.stderr}")

    def test_f3_t2_es_module_and_commonjs_interop_in_node(self) -> None:
        text = "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।\nमामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥ १ ॥"
        out = get_ts_harness().run_js(
            """
            const { analyzeShloka } = chandas;
            const { formatShlokaLines, formatShlokaWithMeter } = fmt;
            console.log(JSON.stringify({
              a: analyzeShloka(input),
              l: formatShlokaLines(input, undefined),
              m: formatShlokaWithMeter(input)
            }));
            """,
            text,
        )
        self.assertEqual(out["l"], out["m"]["lines"])
        self.assertTrue(out["a"]["isValid"])

    def test_f3_t2_no_browser_globals_in_core_modules(self) -> None:
        text = "त्वमेव माता च पिता त्वमेव\nत्वमेव बन्धुश्च सखा त्वमेव ।\nत्वमेव विद्या द्रविणं त्वमेव\nत्वमेव सर्वं मम देव देव ॥ १ ॥"
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              hasWindow: typeof window,
              hasDocument: typeof document,
              res: fmt.formatShlokaWithMeter(input),
              analysis: chandas.analyzeShloka(input)
            }));
            """,
            text,
        )
        self.assertEqual(out["hasWindow"], "undefined")
        self.assertEqual(out["hasDocument"], "undefined")
        self.assertTrue(out["analysis"]["isValid"])

    def test_f3_t2_reused_compiled_artifacts_stateless_across_calls(self) -> None:
        valid = "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।\nमामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥ १ ॥"
        buggy = "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।\nन हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        prose = load_json("content/ramayana/mangala_shloka.json")["verses"][16]["text"]
        out = get_ts_harness().run_js(
            """
            const r1 = chandas.analyzeShloka(input.valid);
            chandas.analyzeShloka(input.buggy);
            chandas.analyzeShloka(input.prose);
            fmt.formatShlokaWithMeter(input.buggy, { forceMeterReflow: true });
            const r2 = chandas.analyzeShloka(input.valid);
            console.log(JSON.stringify({ r1, r2 }));
            """,
            {"valid": valid, "buggy": buggy, "prose": prose},
        )
        self.assertEqual(out["r1"], out["r2"])

    def test_f3_t2_project_wide_tsc_no_emit(self) -> None:
        self.assertTrue(os.path.isfile(CHANDAS_TS), f"Missing {CHANDAS_TS}")
        res = subprocess.run(
            ["npx", "tsc", "--noEmit"],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(res.returncode, 0, f"Project-wide tsc --noEmit failed:\n{res.stdout}\n{res.stderr}")

    # --- F4 Boundaries (5 tests) ---

    def test_f4_t2_prose_bypass_in_proofread_mode(self) -> None:
        mangala_17 = load_json("content/ramayana/mangala_shloka.json")["verses"][16]["text"]
        html = get_ssr_harness().render_card({"text": mangala_17, "proofreadMode": True})
        soup = BeautifulSoup(html, "lxml")
        self.assertEqual(len(soup.select(".shloka-line")), 0)
        self.assertEqual(len(soup.find_all("mark")), 0)
        self.assertGreaterEqual(len(soup.find_all("p")), 1)

    def test_f4_t2_non_devanagari_script_context_no_mark_corruption(self) -> None:
        # Verify via live headless Chrome on ?proofread=1 switched to IAST & Telugu
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/shlok-mala/4/?proofread=1", clear_storage=True)
        # First ensure proofread mode is actually active (fails pre-M2)
        snap = browser_get_proofread_snapshot(chrome)
        self.assertGreater(snap["meterMatches"], 0, "Proofread Mode not active on ?proofread=1")

        # Switch script via ScriptSwitcher UI to IAST (async await for React dropdown commit)
        switched = chrome.evaluate(
            """
            (async () => {
              const btn = document.querySelector('button[aria-label="Switch reading script & language"]');
              if (!btn) return false;
              btn.click();
              await new Promise(r => setTimeout(r, 60));
              const item = Array.from(document.querySelectorAll('[role="menuitem"]')).find(m => /IAST/i.test(m.innerText));
              if (!item) return false;
              item.click();
              return true;
            })()
            """,
            await_promise=True,
        )
        self.assertTrue(switched)
        chrome.evaluate("new Promise(r => setTimeout(r, 200))", await_promise=True)
        iast_snap = browser_get_proofread_snapshot(chrome)
        self.assertEqual(iast_snap["marksInLines"], 0, "Devanagari UTF-16 <mark> highlights must not corrupt transliterated IAST lines")
        self.assertEqual(chrome.get_errors(), [])

    def test_f4_t2_empty_text_renders_safely_without_crash(self) -> None:
        html_off = get_ssr_harness().render_card({"text": "", "proofreadMode": False})
        html_on = get_ssr_harness().render_card({"text": "", "proofreadMode": True})
        self.assertEqual(BeautifulSoup(html_off, "lxml").select(".shloka-line"), [])
        self.assertEqual(BeautifulSoup(html_on, "lxml").find_all("mark"), [])

    def test_f4_t2_readonly_mode_without_on_apply_fix_callback(self) -> None:
        buggy = (
            "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।\n"
            "न हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        )
        html = get_ssr_harness().render_card({"text": buggy, "proofreadMode": True}, with_on_apply_fix=False)
        soup = BeautifulSoup(html, "lxml")
        self.assertGreaterEqual(len(soup.select(".shloka-line mark")), 1)
        self.assertRegex(soup.get_text(" ", strip=True), DEVANAGARI_RE)
        fix_btns = [
            b for b in soup.find_all("button")
            if re.search(r"auto.?fix|सुधार|ठीक", b.get_text(" ", strip=True) + " " + (b.get("aria-label") or ""), re.I)
            and not b.has_attr("disabled")
        ]
        self.assertEqual(len(fix_btns), 0, "Enabled Auto-Fix button must not render when onApplyFix is undefined")

    def test_f4_t2_multiple_diagnostics_same_line_non_overlapping_marks(self) -> None:
        buggy = (
            "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।\n"
            "न हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        )
        html = get_ssr_harness().render_card({"text": buggy, "proofreadMode": True})
        soup = BeautifulSoup(html, "lxml")
        lines = soup.select(".shloka-line")
        self.assertEqual(len(lines), 2)
        line0 = lines[0]
        marks = line0.find_all("mark")
        self.assertGreaterEqual(len(marks), 2, f"Expected >=2 non-overlapping marks on line 0, got {len(marks)}")
        self.assertEqual(line0.get_text(), "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।")

    # --- F5 Boundaries (5 tests) ---

    def test_f5_t2_invalid_proofread_query_values_stay_disabled(self) -> None:
        server, chrome = get_browser()
        # First confirm proofread toggle/integration exists so pre-M2 doesn't fake-pass
        chrome.navigate(f"{server.base_url}/books/ramayana/", clear_storage=True)
        self.assertIsNotNone(browser_find_proofread_button(chrome), "Proofread Mode UI not integrated yet")

        for q in ("proofread=0", "proofread=false", "proofread=foo"):
            chrome.navigate(f"{server.base_url}/books/ramayana/?{q}", clear_storage=True)
            snap = browser_get_proofread_snapshot(chrome)
            self.assertEqual(snap["marksInLines"], 0)
            self.assertEqual(snap["shuddhamCount"], 0)

    def test_f5_t2_mangala_17_prose_bypass_on_ramayana_gateway_with_proofread_1(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/ramayana/?proofread=1", clear_storage=True)
        snap = browser_get_proofread_snapshot(chrome)
        self.assertGreater(snap["meterMatches"], 0, "Proofread Mode did not activate on ?proofread=1")

        m17 = chrome.evaluate(
            """
            (() => {
              const el = document.getElementById('RAM_k01_M18');
              if (!el) return null;
              return {
                shlokaLines: el.querySelectorAll('.shloka-line').length,
                marks: el.querySelectorAll('mark').length,
                pCount: el.querySelectorAll('p').length,
                hasErrorBadge: /त्रुटि|error/i.test(el.innerText)
              };
            })()
            """
        )
        self.assertIsNotNone(m17)
        self.assertEqual(m17["shlokaLines"], 0)
        self.assertEqual(m17["marks"], 0)
        self.assertGreaterEqual(m17["pCount"], 1)
        self.assertFalse(m17["hasErrorBadge"])

    def test_f5_t2_search_filter_combined_with_proofread_mode_in_sarga_reader(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/ramayana/balakanda/sarga-1/?proofread=1", clear_storage=True)
        init_snap = browser_get_proofread_snapshot(chrome)
        self.assertGreater(init_snap["meterMatches"], 0, "Proofread Mode did not activate on sarga-1/?proofread=1")

        filtered_articles = chrome.evaluate(
            """
            (() => {
              const input = document.querySelector('input[type="text"]');
              if (!input) return -1;
              const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
              setter.call(input, 'वाल्मीकि');
              input.dispatchEvent(new Event('input', { bubbles: true }));
              return document.querySelectorAll('article').length;
            })()
            """
        )
        chrome.evaluate("new Promise(r => setTimeout(r, 150))", await_promise=True)
        filtered_articles = chrome.evaluate("document.querySelectorAll('article').length")
        self.assertGreater(filtered_articles, 0)
        self.assertLess(filtered_articles, 100)
        self.assertGreater(browser_get_proofread_snapshot(chrome)["meterMatches"], 0)

        chrome.evaluate(
            """
            (() => {
              const input = document.querySelector('input[type="text"]');
              const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
              setter.call(input, '');
              input.dispatchEvent(new Event('input', { bubbles: true }));
            })()
            """
        )
        chrome.evaluate("new Promise(r => setTimeout(r, 150))", await_promise=True)
        self.assertEqual(chrome.evaluate("document.querySelectorAll('article').length"), 100)

    def test_f5_t2_script_switch_to_iast_while_proofread_mode_active(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/ramayana/?proofread=1", clear_storage=True)
        self.assertGreater(browser_get_proofread_snapshot(chrome)["meterMatches"], 0)

        chrome.evaluate(
            """
            (async () => {
              const btn = document.querySelector('button[aria-label="Switch reading script & language"]');
              btn.click();
              await new Promise(r => setTimeout(r, 60));
              const item = Array.from(document.querySelectorAll('[role="menuitem"]')).find(m => /IAST/i.test(m.innerText));
              item.click();
            })()
            """,
            await_promise=True,
        )
        chrome.evaluate("new Promise(r => setTimeout(r, 200))", await_promise=True)
        iast_info = chrome.evaluate(
            """
            (() => {
              const firstLine = document.querySelector('.shloka-line');
              return {
                text: firstLine ? firstLine.textContent : '',
                nested: firstLine ? firstLine.children.length : -1
              };
            })()
            """
        )
        self.assertRegex(iast_info["text"], r"[a-zA-Zāīūṛṃḥśṣṇṭḍ]")
        self.assertEqual(iast_info["nested"], 0)
        self.assertEqual(chrome.get_errors(), [])

    def test_f5_t2_no_hydration_mismatch_or_console_errors_on_proofread_routes(self) -> None:
        server, chrome = get_browser()
        for route in (
            "/books/ramayana/?proofread=1",
            "/books/ramayana/balakanda/sarga-1/?proofread=1",
            "/books/shlok-mala/1/?proofread=1",
        ):
            chrome.navigate(f"{server.base_url}{route}", clear_storage=True)
            self.assertGreater(
                browser_get_proofread_snapshot(chrome)["meterMatches"],
                0,
                f"Proofread Mode did not activate on {route}",
            )
            errs = chrome.get_errors()
            self.assertEqual(errs, [], f"Console/hydration errors on {route}: {errs}")

    # --- F6 Boundaries (5 tests) ---

    def test_f6_t2_dinacharya_time_continuity_no_gaps_across_24h_cycle(self) -> None:
        with open(os.path.join(OUT_DIR, "campus", "index.html"), "r", encoding="utf-8") as f:
            soup = BeautifulSoup(f.read(), "lxml")
        section = soup.find("section", attrs={"aria-labelledby": "dinacharya-heading"})
        times = [t.get_text(strip=True) for t in section.select("ol > li time")]
        self.assertEqual(len(times), 18)
        pairs = [tuple(p.strip() for p in t.split("–")) for t in times]
        for i in range(len(pairs) - 1):
            self.assertEqual(pairs[i][1], pairs[i + 1][0], f"Time gap between slot {i} and {i+1}: {pairs[i]} -> {pairs[i+1]}")
        self.assertEqual(pairs[-1][1], pairs[0][0], "24h cycle must wrap back to 4:45 AM")

    def test_f6_t2_no_decorative_empty_time_or_empty_descriptions(self) -> None:
        with open(os.path.join(OUT_DIR, "campus", "index.html"), "r", encoding="utf-8") as f:
            soup = BeautifulSoup(f.read(), "lxml")
        dinacharya = soup.find("section", attrs={"aria-labelledby": "dinacharya-heading"})
        for li in dinacharya.select("ol > li"):
            self.assertTrue(len(li.find("time").get_text(strip=True)) > 0)
            self.assertTrue(len(li.find("h3").get_text(strip=True)) > 0)
            self.assertTrue(len(li.find("p").get_text(strip=True)) > 20)
            dot = li.find("span", attrs={"aria-hidden": "true"})
            self.assertIsNotNone(dot)
        facilities = soup.find("section", attrs={"aria-labelledby": "facilities-heading"})
        for art in facilities.find_all("article"):
            self.assertTrue(len(art.find("h3").get_text(strip=True)) > 0)
            self.assertTrue(len(art.find("p").get_text(strip=True)) > 20)

    def test_f6_t2_campus_route_trailing_slash_and_console_cleanliness(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/campus/", clear_storage=True)
        self.assertEqual(chrome.get_errors(), [])
        headings = chrome.evaluate(
            "Array.from(document.querySelectorAll('h1, h2, h3, h4')).map(h => Number(h.tagName[1]))"
        )
        for prev, curr in zip(headings, headings[1:]):
            self.assertLessEqual(curr - prev, 1, f"Skipped heading level in campus page: {headings}")

    def test_f6_t2_campus_images_have_nonempty_alt_text(self) -> None:
        with open(os.path.join(OUT_DIR, "campus", "index.html"), "r", encoding="utf-8") as f:
            soup = BeautifulSoup(f.read(), "lxml")
        main = soup.find("main", id="main-content")
        imgs = main.find_all("img")
        self.assertGreaterEqual(len(imgs), 1)
        for img in imgs:
            alt = (img.get("alt") or "").strip()
            self.assertTrue(len(alt) >= 10, f"Image missing descriptive alt text: {img}")

    def test_f6_t2_campus_zero_shloka_containers_no_false_proofread_triggers(self) -> None:
        with open(os.path.join(OUT_DIR, "campus", "index.html"), "r", encoding="utf-8") as f:
            soup = BeautifulSoup(f.read(), "lxml")
        self.assertEqual(len(soup.select(".shloka-container")), 0)
        self.assertEqual(len(soup.select(".shloka-line")), 0)
        self.assertEqual(len(soup.find_all("mark")), 0)

        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/campus/?proofread=1", clear_storage=True)
        snap = browser_get_proofread_snapshot(chrome)
        self.assertEqual(snap["lineCount"], 0)
        self.assertEqual(snap["marksInLines"], 0)
        self.assertEqual(chrome.get_errors(), [])


# ===========================================================================
# TIER 3: CROSS-FEATURE COMBINATIONS (10 pairwise tests)
# ===========================================================================


class TestTier3Combinations(unittest.TestCase):
    def test_t3_01_format_reflow_x_analyze_x_autofix_roundtrip(self) -> None:
        single_buggy = "सत्यं एव सदा वन्दे धर्मं पश्यामि नित्यशः । अहं हि राघवं वन्दे लभते परमां गतिम ॥ १ ॥"
        out = get_ts_harness().run_js(
            """
            const formatted = fmt.formatShlokaWithMeter(input);
            let current = formatted.lines.join('\\n');
            const initial = chandas.analyzeShloka(current);
            for (let step = 0; step < 10; step++) {
              const a = chandas.analyzeShloka(current);
              const d = a.diagnostics.find(x => x.autoFix);
              if (!d) break;
              const lines = current.split('\\n');
              const l = lines[d.autoFix.lineIndex];
              lines[d.autoFix.lineIndex] = l.slice(0, d.autoFix.charStart) + d.autoFix.replacement + l.slice(d.autoFix.charEnd);
              current = lines.join('\\n');
            }
            const afterFmt = fmt.formatShlokaWithMeter(current);
            const finalAnalysis = chandas.analyzeShloka(afterFmt.lines.join('\\n'));
            console.log(JSON.stringify({ formatted, initial, afterFmt, finalAnalysis }));
            """,
            single_buggy,
        )
        self.assertEqual(len(out["formatted"]["lines"]), 2)
        self.assertGreaterEqual(len(out["initial"]["diagnostics"]), 2)
        self.assertTrue(out["finalAnalysis"]["isValid"], f"Remaining diagnostics: {out['finalAnalysis']['diagnostics']}")
        self.assertEqual(len(out["afterFmt"]["lines"]), 2)

    def test_t3_02_preformatted_corpus_preserve_x_chandas_detection(self) -> None:
        m1 = {s["id"]: s["sanskrit"] for s in load_json("content/shlok_mala/shlok_mala_1.json")["shlokas"]}
        m4 = {s["id"]: s["sanskrit"] for s in load_json("content/shlok_mala/shlok_mala_4.json")["shlokas"]}
        cases = [
            ("SH_S1", m1["SH_S1"], "anushtubh"),
            ("SH_S3", m1["SH_S3"], "anushtubh"),
            ("SH_S48", m1["SH_S48"], "upajati"),
            ("makaranda-shlok-2", m4["makaranda-shlok-2"], "shardulavikridita"),
        ]
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify(input.map(t => ({
              lines: fmt.formatShlokaLines(t),
              withMeter: fmt.formatShlokaWithMeter(t),
              cls: fmt.getShlokaMeterClass(t.split('\\n'))
            }))));
            """,
            [c[1] for c in cases],
        )
        for idx, (cid, raw, meter_key) in enumerate(cases):
            expected_lines = raw.split("\n")
            self.assertEqual(out[idx]["lines"], expected_lines, f"{cid} mutated by formatShlokaLines")
            self.assertEqual(out[idx]["withMeter"]["lines"], expected_lines)
            self.assertEqual(out[idx]["withMeter"]["meterClass"], out[idx]["cls"])
            self.assertRegex(out[idx]["withMeter"]["meter"]["meterName"], METER_REGEX[meter_key])

    def test_t3_03_proofread_off_vs_on_dom_invariant(self) -> None:
        buggy = (
            "सत्यं एव वदाम्यहं धर्मं आचर सर्वदा ।\n"
            "न हि सत्यात्परो धर्मो विद्यते भुवनत्रये ॥ १ ॥"
        )
        html_off = get_ssr_harness().render_card({"text": buggy, "proofreadMode": False})
        html_on = get_ssr_harness().render_card({"text": buggy, "proofreadMode": True}, with_on_apply_fix=True)

        self.assertEqual(len(SHLOKA_LINE_PURE_RE.findall(html_off)), 2)
        soup_off = BeautifulSoup(html_off, "lxml")
        self.assertEqual(len(soup_off.find_all("mark")), 0)

        soup_on = BeautifulSoup(html_on, "lxml")
        self.assertGreaterEqual(len(soup_on.select(".shloka-line mark")), 2)
        self.assertRegex(soup_on.get_text(" ", strip=True), METER_REGEX["anushtubh"])
        for btn in soup_on.find_all("button"):
            self.assertNotIn("shloka-line", btn.get("class") or [])

    def test_t3_04_proofread_mode_x_script_switching_roundtrip(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/shlok-mala/4/?proofread=1", clear_storage=True)
        init_snap = browser_get_proofread_snapshot(chrome)
        self.assertGreater(init_snap["meterMatches"], 0)
        deva_text = chrome.evaluate("document.querySelector('#makaranda-shlok-1 .shloka-line')?.textContent || ''")

        for target_script in ("IAST", "Telugu", "Devanagari"):
            chrome.evaluate(
                f"""
                (async () => {{
                  const btn = document.querySelector('button[aria-label="Switch reading script & language"]');
                  btn.click();
                  await new Promise(r => setTimeout(r, 60));
                  const item = Array.from(document.querySelectorAll('[role="menuitem"]')).find(m => new RegExp({json.dumps(target_script)}, 'i').test(m.innerText));
                  item.click();
                }})()
                """,
                await_promise=True,
            )
            chrome.evaluate("new Promise(r => setTimeout(r, 200))", await_promise=True)
            line_text = chrome.evaluate("document.querySelector('#makaranda-shlok-1 .shloka-line')?.textContent || ''")
            if target_script == "IAST":
                self.assertRegex(line_text, r"[a-zA-Zāīūṛṃḥśṣṇṭḍ]")
            elif target_script == "Telugu":
                self.assertRegex(line_text, r"[\u0C00-\u0C7F]")
            else:
                self.assertEqual(line_text, deva_text)
        self.assertEqual(chrome.get_errors(), [])

    def test_t3_05_proofread_query_param_x_static_export_hydration(self) -> None:
        for rel in (
            "out/books/ramayana/index.html",
            "out/books/ramayana/balakanda/sarga-1/index.html",
            "out/books/shlok-mala/4/index.html",
        ):
            with open(os.path.join(REPO_ROOT, rel), "r", encoding="utf-8") as f:
                soup = BeautifulSoup(f.read(), "lxml")
            self.assertEqual(len(soup.select(".shloka-line mark")), 0)
            self.assertIsNone(soup.find(string=re.compile(r"BAILOUT_TO_CLIENT_SIDE_RENDERING")))

        server, chrome = get_browser()
        for route in (
            "/books/ramayana/?proofread=1",
            "/books/ramayana/balakanda/sarga-1/?proofread=1",
            "/books/shlok-mala/4/?proofread=1",
        ):
            chrome.navigate(f"{server.base_url}{route}", clear_storage=True)
            snap = browser_get_proofread_snapshot(chrome)
            self.assertGreater(snap["meterMatches"], 0, f"Hydrated ?proofread=1 failed on {route}")
            self.assertEqual(chrome.get_errors(), [])

    def test_t3_06_proofread_autofix_x_session_state_and_reload_isolation(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/shlok-mala/4/?proofread=1", clear_storage=True)
        snap = browser_get_proofread_snapshot(chrome)
        self.assertGreaterEqual(snap["autoFixButtons"], 1)

        before_ls = chrome.evaluate("JSON.stringify(localStorage)")
        clicked = chrome.evaluate(
            """
            (() => {
              const btn = Array.from(document.querySelectorAll('button')).find(b => {
                if (b.disabled) return false;
                const lbl = [b.innerText, b.getAttribute('aria-label'), b.getAttribute('title')].filter(Boolean).join(' ');
                return /auto.?fix|सुधार|ठीक/i.test(lbl);
              });
              if (!btn) return null;
              const container = btn.closest('article') || btn.parentElement;
              const orig = container.innerText;
              btn.click();
              return { id: container.id, orig };
            })()
            """
        )
        self.assertIsNotNone(clicked)
        chrome.evaluate("new Promise(r => setTimeout(r, 150))", await_promise=True)
        after_ls = chrome.evaluate("JSON.stringify(localStorage)")
        self.assertEqual(before_ls, after_ls)
        chrome.reload()
        reloaded = chrome.evaluate(f"document.getElementById({json.dumps(clicked['id'])})?.innerText || ''")
        self.assertEqual(reloaded, clicked["orig"])

    def test_t3_07_sarga_reader_normal_vs_focus_mode_proofread(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/ramayana/balakanda/sarga-1/?proofread=1", clear_storage=True)
        normal = browser_get_proofread_snapshot(chrome)
        self.assertGreater(normal["meterMatches"], 0)
        self.assertEqual(normal["mainCount"], 1)

        chrome.evaluate("document.querySelector('button[aria-label=\"Toggle focus reading mode\"]').click()")
        chrome.evaluate("new Promise(r => setTimeout(r, 200))", await_promise=True)
        focus = browser_get_proofread_snapshot(chrome)
        self.assertGreater(focus["meterMatches"], 0)

        chrome.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))")
        chrome.evaluate("new Promise(r => setTimeout(r, 150))", await_promise=True)
        self.assertEqual(browser_get_proofread_snapshot(chrome)["mainCount"], 1)
        self.assertEqual(chrome.get_errors(), [])

    def test_t3_08_prose_bypass_x_proofread_mode_and_formatter(self) -> None:
        mangala_17 = load_json("content/ramayana/mangala_shloka.json")["verses"][16]["text"]
        ts_out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify({
              a: chandas.analyzeShloka(input),
              f: fmt.formatShlokaWithMeter(input, { forceMeterReflow: true })
            }));
            """,
            mangala_17,
        )
        self.assertEqual(ts_out["a"]["meterType"], "prose")
        self.assertEqual(ts_out["a"]["recommendedLayout"], "prose")
        self.assertEqual(ts_out["a"]["diagnostics"], [])
        self.assertEqual(ts_out["f"]["meter"]["meterType"], "prose")

        ssr_html = get_ssr_harness().render_card({"text": mangala_17, "proofreadMode": True})
        soup = BeautifulSoup(ssr_html, "lxml")
        self.assertEqual(len(soup.select(".shloka-line")), 0)
        self.assertEqual(len(soup.find_all("mark")), 0)

    def test_t3_09_campus_x_books_landmarks_and_wcag_aa_tokens(self) -> None:
        routes = [
            "out/campus/index.html",
            "out/books/index.html",
            "out/books/ramayana/index.html",
            "out/books/ramayana/balakanda/sarga-1/index.html",
            "out/books/shlok-mala/1/index.html",
            "out/books/shlok-mala/2/index.html",
            "out/books/shlok-mala/3/index.html",
            "out/books/shlok-mala/4/index.html",
        ]
        for rel in routes:
            with open(os.path.join(REPO_ROOT, rel), "r", encoding="utf-8") as f:
                soup = BeautifulSoup(f.read(), "lxml")
            mains = soup.find_all("main")
            self.assertEqual(len(mains), 1, f"{rel} must have 1 <main>")
            self.assertEqual(mains[0].get("id"), "main-content")
            self.assertGreaterEqual(len(soup.find_all("h1")), 1)
            self.assertIsNotNone(soup.find("header"))
            self.assertIsNotNone(soup.find("footer"))

        with open(GLOBALS_CSS, "r", encoding="utf-8") as f:
            css = f.read()
        self.assertIn(":focus-visible", css)
        self.assertIn("prefers-reduced-motion", css)

        # Parse theme blocks and verify >=4.5:1 WCAG AA contrast
        for theme in ("light", "dark", "bhojpatra"):
            m = re.search(rf'\[data-theme="{theme}"\]\s*\{{(.*?)\}}', css, re.S)
            self.assertIsNotNone(m, f"Missing theme block {theme}")
            vars_map = dict(re.findall(r"--([a-z0-9-]+)\s*:\s*([^;]+);", m.group(1)))
            canvas = parse_hex_color(vars_map["bg-canvas"])
            surface = parse_hex_color(vars_map["bg-surface"])
            self.assertIsNotNone(canvas)
            self.assertIsNotNone(surface)
            for fg_key in ("text-primary", "text-secondary", "accent-primary", "status-success", "status-warning", "status-danger"):
                fg = parse_hex_color(vars_map[fg_key])
                self.assertIsNotNone(fg, f"Expected hex color for {theme} --{fg_key}")
                self.assertGreaterEqual(contrast_ratio(fg, canvas), 4.5, f"{theme} {fg_key} vs canvas < 4.5:1")
                self.assertGreaterEqual(contrast_ratio(fg, surface), 4.5, f"{theme} {fg_key} vs surface < 4.5:1")

    def test_t3_10_prastara_disclosure_aria_x_keyboard_accessibility(self) -> None:
        server, chrome = get_browser()
        chrome.navigate(f"{server.base_url}/books/ramayana/?proofread=1", clear_storage=True)
        toggled = chrome.evaluate(
            """
            (async () => {
              const btn = Array.from(document.querySelectorAll('button')).find(b => {
                const lbl = [b.innerText, b.getAttribute('aria-label'), b.getAttribute('title')].filter(Boolean).join(' ');
                return b.hasAttribute('aria-expanded') && /prastara|प्रस्तार|लघु|गुरु|matra|मात्रा/i.test(lbl);
              });
              if (!btn) return null;
              const before = btn.getAttribute('aria-expanded');
              const controls = btn.getAttribute('aria-controls');
              btn.click();
              await new Promise(r => setTimeout(r, 60));
              const after = btn.getAttribute('aria-expanded');
              const panel = controls ? document.getElementById(controls) : btn.parentElement;
              const panelText = panel ? panel.innerText : '';
              return { before, after, controls, panelText, type: btn.getAttribute('type') };
            })()
            """,
            await_promise=True,
        )
        self.assertIsNotNone(toggled, "Collapsible Prastara disclosure button not found in live DOM")
        self.assertEqual(toggled["type"], "button")
        self.assertEqual(toggled["before"], "false")
        self.assertEqual(toggled["after"], "true")
        self.assertRegex(toggled["panelText"], r"[LGलगु]")


# ===========================================================================
# TIER 4: REAL-WORLD SCENARIOS (7 scenarios)
# ===========================================================================


class TestTier4Scenarios(unittest.TestCase):
    def test_t4_01_mangala_shloka_full_corpus_audit(self) -> None:
        verses = load_json("content/ramayana/mangala_shloka.json")["verses"]
        self.assertEqual(len(verses), 17)
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify(input.map(t => ({
              norm: fmt.normalizeShloka(t),
              defFmt: fmt.formatShlokaWithMeter(t),
              reflowLines: fmt.formatShlokaLines(t, { forceMeterReflow: true }),
              analysis: chandas.analyzeShloka(t)
            }))));
            """,
            [v["text"] for v in verses],
        )
        for idx, (v, res) in enumerate(zip(verses, out), start=1):
            self.assertEqual(res["norm"], v["text"].strip())
            assert_chandas_result_invariants(self, v["text"], res["analysis"])
            if idx in (1, 2):
                self.assertRegex(res["analysis"]["meterName"], METER_REGEX["shardulavikridita"])
                self.assertEqual(len(res["defFmt"]["lines"]), 2)
                self.assertEqual(len(res["reflowLines"]), 4)
            elif idx in (11, 12):
                self.assertRegex(res["analysis"]["meterName"], METER_REGEX["upajati"])
            elif idx == 14:
                self.assertEqual(res["analysis"]["meterType"], "matra")
                self.assertRegex(res["analysis"]["meterName"], METER_REGEX["arya"])
            elif idx == 17:
                self.assertEqual(res["analysis"]["meterType"], "prose")
                self.assertEqual(res["analysis"]["recommendedLayout"], "prose")
                self.assertEqual(res["analysis"]["diagnostics"], [])
            else:
                self.assertEqual(res["analysis"]["meterType"], "anushtubh", f"Mangala #{idx} expected Anushtubh")

    def test_t4_02_shlok_mala_4_makaranda_editorial_proofreading_workflow(self) -> None:
        shlokas = load_json("content/shlok_mala/shlok_mala_4.json")["shlokas"]
        self.assertEqual(len(shlokas), 85)
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify(input.map(t => ({
              fmt: fmt.formatShlokaWithMeter(t),
              analysis: chandas.analyzeShloka(t)
            }))));
            """,
            [s["sanskrit"] for s in shlokas],
        )
        by_id = {s["id"]: (s["sanskrit"], out[i]) for i, s in enumerate(shlokas)}

        m1_text, m1 = by_id["makaranda-shlok-1"]
        self.assertRegex(m1["analysis"]["meterName"], METER_REGEX["shardulavikridita"])
        self.assertFalse(m1["analysis"]["isValid"])
        m1_codes = {d["code"] for d in m1["analysis"]["diagnostics"]}
        self.assertIn("EXTRA_SYLLABLE", m1_codes)

        _, m2 = by_id["makaranda-shlok-2"]
        self.assertRegex(m2["analysis"]["meterName"], METER_REGEX["shardulavikridita"])
        self.assertTrue(m2["analysis"]["isValid"])

        for sid in ("makaranda-shlok-3", "makaranda-shlok-4"):
            _, res = by_id[sid]
            self.assertRegex(res["analysis"]["meterName"], METER_REGEX["shalini"])
            self.assertEqual(res["analysis"]["syllablesPerPada"], [11, 11, 11, 11])

        _, m62 = by_id["makaranda-shlok-62"]
        self.assertEqual(m62["analysis"]["meterType"], "anushtubh")

        for s, res in zip(shlokas, out):
            assert_chandas_result_invariants(self, s["sanskrit"], res["analysis"])
            self.assertEqual(res["fmt"]["lines"], s["sanskrit"].split("\n"))

    def test_t4_03_shlok_mala_1_to_3_mixed_2l_3l_4l_corpus_sweep(self) -> None:
        all_shlokas: List[Dict[str, Any]] = []
        for idx in (1, 2, 3):
            all_shlokas.extend(load_json(f"content/shlok_mala/shlok_mala_{idx}.json")["shlokas"])
        self.assertEqual(len(all_shlokas), 531)

        out = get_ts_harness().run_js(
            """
            const results = input.map(t => ({
              lines: fmt.formatShlokaLines(t),
              withMeter: fmt.formatShlokaWithMeter(t)
            }));
            console.log(JSON.stringify(results));
            """,
            [s["sanskrit"] for s in all_shlokas],
        )
        by_id = {s["id"]: (s["sanskrit"], out[i]) for i, s in enumerate(all_shlokas)}
        for s, item in zip(all_shlokas, out):
            self.assertEqual(item["lines"], s["sanskrit"].split("\n"), f"Line preservation failed for {s['id']}")
            assert_chandas_result_invariants(self, s["sanskrit"], item["withMeter"]["meter"])

        for sid in ("SH_S3", "SH2_S13"):
            _, item = by_id[sid]
            self.assertEqual(item["withMeter"]["meter"]["meterType"], "anushtubh")
            self.assertEqual(len(item["withMeter"]["meter"]["syllablesPerPada"]), 6)

        for sid in ("SH_S48", "gita-shlok-4"):
            _, item = by_id[sid]
            self.assertRegex(item["withMeter"]["meter"]["meterName"], METER_REGEX["upajati"])
            self.assertEqual(item["withMeter"]["meter"]["syllablesPerPada"], [11, 11, 11, 11])

        # Reflow check on flattened single-line versions of 2L, 3L, and 4L verses
        reflow_in = [by_id[k][0].replace("\n", " ") for k in ("SH_S1", "SH_S3", "SH_S48")]
        reflow_out = get_ts_harness().run_js(
            "console.log(JSON.stringify(input.map(t => fmt.formatShlokaLines(t))));",
            reflow_in,
        )
        self.assertEqual([len(x) for x in reflow_out], [2, 3, 4])

    def test_t4_04_balakanda_sarga_1_end_to_end_reader_corpus(self) -> None:
        verses = load_json("content/ramayana/balakanda/sarga_1.json")["verses"]
        self.assertEqual(len(verses), 100)
        out = get_ts_harness().run_js(
            """
            console.log(JSON.stringify(input.map(t => ({
              fmt: fmt.formatShlokaWithMeter(t),
              analysis: chandas.analyzeShloka(t)
            }))));
            """,
            [v["text"] for v in verses],
        )
        by_id = {v["id"]: (v["text"], out[i]) for i, v in enumerate(verses)}
        for v, item in zip(verses, out):
            assert_chandas_result_invariants(self, v["text"], item["analysis"])
            self.assertGreaterEqual(len(item["fmt"]["lines"]), 1)

        self.assertEqual(by_id["RAM_k01_S001_V001"][1]["analysis"]["meterType"], "anushtubh")
        self.assertEqual(len(by_id["RAM_k01_S001_V013"][1]["analysis"]["syllablesPerPada"]), 6)
        self.assertEqual(len(by_id["RAM_k01_S001_V014"][1]["fmt"]["lines"]), 1)
        self.assertGreaterEqual(len(by_id["RAM_k01_S001_V100"][1]["analysis"]["padas"]), 4)

    def test_t4_05_live_browser_proofread_journey_across_routes(self) -> None:
        server, chrome = get_browser()
        # 1. Campus verification
        chrome.navigate(f"{server.base_url}/campus/", clear_storage=True)
        campus_snap = chrome.evaluate(
            """
            (() => ({
              mains: document.querySelectorAll('main#main-content').length,
              allMains: document.querySelectorAll('main').length,
              times: document.querySelectorAll('ol li time').length,
              facilities: document.querySelectorAll('section[aria-labelledby="facilities-heading"] article').length
            }))()
            """
        )
        self.assertEqual(campus_snap, {"mains": 1, "allMains": 1, "times": 18, "facilities": 6})

        # 2. General reader mode on Ramayana Gateway
        chrome.navigate(f"{server.base_url}/books/ramayana/", clear_storage=True)
        gen_snap = browser_get_proofread_snapshot(chrome)
        self.assertEqual(gen_snap["marksInLines"], 0)
        self.assertEqual(gen_snap["shuddhamCount"], 0)

        # 3. Toggle Proofread Mode on + verify Mangala #17 prose bypass
        browser_click_proofread_toggle(chrome)
        pr_snap = browser_get_proofread_snapshot(chrome)
        self.assertGreater(pr_snap["meterMatches"], 0)
        m17_lines = chrome.evaluate("document.querySelectorAll('#RAM_k01_M18 .shloka-line').length")
        self.assertEqual(m17_lines, 0)

        # 4. Shlok Mala 4 ?proofread=1 -> Auto-Fix -> Script switch -> Reload reset
        chrome.navigate(f"{server.base_url}/books/shlok-mala/4/?proofread=1", clear_storage=True)
        m4_snap = browser_get_proofread_snapshot(chrome)
        self.assertGreaterEqual(m4_snap["autoFixButtons"], 1)

        orig_m1 = chrome.evaluate("document.getElementById('makaranda-shlok-1')?.innerText || ''")
        chrome.evaluate(
            """
            (() => {
              const btn = Array.from(document.querySelectorAll('button')).find(b => {
                const lbl = [b.innerText, b.getAttribute('aria-label'), b.getAttribute('title')].filter(Boolean).join(' ');
                return /auto.?fix|सुधार|ठीक/i.test(lbl);
              });
              if (btn) btn.click();
            })()
            """
        )
        chrome.evaluate("new Promise(r => setTimeout(r, 150))", await_promise=True)
        chrome.reload()
        self.assertEqual(chrome.evaluate("document.getElementById('makaranda-shlok-1')?.innerText || ''"), orig_m1)
        self.assertEqual(chrome.get_errors(), [])

    def test_t4_06_editor_sandhi_repair_workflow_end_to_end(self) -> None:
        raw_corrupted = (
            "सत्यं एव सदा वन्दे धर्मम् चरतु सर्वदा। "
            "न हि सत्यात्परो धर्मो लभते परमां गतिम॥ १ ॥"
        )
        out = get_ts_harness().run_js(
            """
            const formatted = fmt.formatShlokaWithMeter(input);
            let text = formatted.lines.join('\\n');
            const initial = chandas.analyzeShloka(text);
            const appliedCodes = [];
            for (let i = 0; i < 15; i++) {
              const cur = chandas.analyzeShloka(text);
              const d = cur.diagnostics.find(x => x.autoFix);
              if (!d) break;
              appliedCodes.push(d.code);
              const lines = text.split('\\n');
              const l = lines[d.autoFix.lineIndex];
              lines[d.autoFix.lineIndex] = l.slice(0, d.autoFix.charStart) + d.autoFix.replacement + l.slice(d.autoFix.charEnd);
              text = lines.join('\\n');
            }
            const finalRes = chandas.analyzeShloka(text);
            console.log(JSON.stringify({ formatted, initial, appliedCodes, finalText: text, finalRes }));
            """,
            raw_corrupted,
        )
        self.assertEqual(len(out["formatted"]["lines"]), 2)
        initial_codes = {d["code"] for d in out["initial"]["diagnostics"]}
        self.assertIn("PADANTA_ANUSVARA_BEFORE_VOWEL", initial_codes)
        self.assertIn("PADANTA_MAKARA_BEFORE_CONSONANT", initial_codes)
        self.assertIn("MISSING_TERMINAL_MAKARA_HALANT", initial_codes)
        self.assertTrue(out["finalRes"]["isValid"], f"Failed to converge to valid shloka: {out['finalRes']}")
        self.assertEqual(out["finalRes"]["diagnostics"], [])

    def test_t4_07_static_export_route_integrity_and_regression_guard(self) -> None:
        server, chrome = get_browser()
        routes = [
            "/",
            "/campus/",
            "/books/",
            "/books/ramayana/",
            "/books/ramayana/balakanda/sarga-1/",
            "/books/shlok-mala/1/",
            "/books/shlok-mala/2/",
            "/books/shlok-mala/3/",
            "/books/shlok-mala/4/",
        ]
        for route in routes:
            with urllib.request.urlopen(f"{server.base_url}{route}", timeout=10) as resp:
                self.assertEqual(resp.status, 200, f"HTTP {resp.status} on {route}")
                _ = resp.read()
            chrome.navigate(f"{server.base_url}{route}", clear_storage=True)
            snap = browser_get_proofread_snapshot(chrome)
            self.assertEqual(snap["mainIdCount"], 1, f"{route} must have single main#main-content")
            self.assertEqual(snap["nestedLineTags"], 0, f"{route} default view must keep .shloka-line pure text")
            errs = chrome.get_errors()
            self.assertEqual(errs, [], f"Browser errors on {route}: {errs}")
            asset_paths = chrome.evaluate(
                """
                Array.from(document.querySelectorAll('script[src], link[rel="stylesheet"][href]'))
                  .map(el => el.getAttribute('src') || el.getAttribute('href'))
                  .filter(u => u && u.startsWith('/_next/static/'))
                """
            )
            for ap in asset_paths[:5]:
                with urllib.request.urlopen(f"{server.base_url}{ap}", timeout=5) as aresp:
                    self.assertEqual(aresp.status, 200, f"Broken static asset {ap} on {route}")
                    _ = aresp.read()

        # Verify Proofread integration also holds across book routes in ?proofread=1
        chrome.navigate(f"{server.base_url}/books/ramayana/?proofread=1", clear_storage=True)
        self.assertGreater(browser_get_proofread_snapshot(chrome)["meterMatches"], 0)


if __name__ == "__main__":
    unittest.main()
