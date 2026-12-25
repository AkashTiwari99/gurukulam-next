#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "=== [1/5] Differential Rule-Engine Audit (all 2,229 Dhātupāṭha roots) ==="
npx tsx scripts/auditPaniniEngines.ts

echo "=== [2/5] Emergent Synthetic Data Factory (5,000+ SLP1 traces) ==="
npx tsx scripts/generateSyntheticPaniniData.ts
gzip -9 -c artifacts/panini-audit/synthetic_panini_traces.jsonl > artifacts/panini-audit/synthetic_panini_traces.jsonl.gz
echo "  compressed bundle: $(ls -lh artifacts/panini-audit/synthetic_panini_traces.jsonl.gz | awk '{print $5}')"

echo "=== [3/5] Colab RLVR Notebook Self-Check (0% leakage + reward test) ==="
python3 - <<'PY'
import json, os, pathlib, re
from collections import Counter

nb = json.loads(pathlib.Path("notebooks/gurukulam_panini_rlvr_colab.ipynb").read_text(encoding="utf-8"))
assert len(nb["cells"]) >= 6, "Unexpected notebook cell count"
os.chdir("artifacts/panini-audit")
ns = {"json": json, "pathlib": pathlib, "re": re, "Counter": Counter, "os": os}
exec("".join(nb["cells"][2]["source"]), ns)
ns["format_sft"] = lambda r: {
    "text": (
        f"Fired sutras: {', '.join(r['fired_sutras'])}\n"
        f"Blocked sutras: {json.dumps(r['blocked_sutras'])}\n"
        f"Output (SLP1): {r['output_slp1']}\n"
        f"Output (Dev): {r['output_dev']}"
    )
}
exec("".join(nb["cells"][4]["source"]), ns)
print("  NOTEBOOK_SELF_CHECK=1")
PY

echo "=== [4/5] TypeScript + Panini Vitest Gates ==="
npx tsc --noEmit
npx vitest run \
  src/lib/panini/__tests__/paniniDhatuEngine.test.ts \
  src/lib/panini/__tests__/paniniSubantaEngine.test.ts \
  src/lib/panini/__tests__/paniniSandhiSamasaEngine.test.ts \
  src/lib/panini/__tests__/paniniRuleCore.test.ts \
  src/lib/panini/__tests__/enginePrecisionFixes.test.ts

echo "=== [5/5] Pure Rule MCP v2.0.0 Smoke Check ==="
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"pipeline","version":"1.0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"rule_trace_competition","arguments":{"word1":"सत्","word2":"आनन्दः"}}}' \
  | npx tsx mcp/gurukulam-mcp.ts | tail -n 1 | python3 -c "
import json, sys
d = json.loads(sys.stdin.read())
obj = json.loads(d['result']['content'][0]['text'])
assert obj['verified'] is True and obj['data']['firedRule']['sutraId'] == '8.2.39'
print('  MCP_SMOKE_CHECK=1 (FIRED 8.2.39, BLOCKED', [b['rule']['sutraId'] for b in obj['data']['blockedRules']], ')')
"

echo "=== PIPELINE COMPLETE: GATE 1 ==="
