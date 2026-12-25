/**
 * Deterministic TypeScript Engine Bridge for FastAPI & external runners.
 * Reuses gurukulam's existing pure TS engines as the single source of truth —
 * zero duplicated grammar logic, zero `any`.
 *
 * Usage:
 *   npx tsx backend/engine_bridge.ts --mode grammar --input "..."
 *   Or line-delimited JSON on stdin: {"id":1,"mode":"chandas","input":"..."}
 */

import readline from 'node:readline';

import { analyzeShloka } from '../src/lib/chandasDetector';
import { ShastraGrammarEngine } from '../src/lib/grammar/ShastraGrammarEngine';
import {
  synthesizeSamasa,
  synthesizeSandhi,
  type SamasaTypeId,
} from '../src/lib/panini/paniniSandhiSamasaEngine';
import {
  analyzeSanskritSentence,
  detectShabdaAlankara,
  numberToSanskrit,
} from '../src/lib/panini/paniniShabdabodhaEngine';
import { analyzeUnknownSubantaForm } from '../src/lib/panini/paniniSubantaEngine';
import { traceSandhiWithCompetition } from '../src/lib/panini/paniniRuleCore';
import { resolvePratyahara } from '../src/lib/panini/pratyaharaEngine';
import { joinSandhiWords, splitSandhiWord } from '../src/lib/panini/sandhiSplitter';

export type EngineMode =
  | 'grammar'
  | 'chandas'
  | 'sandhi_split'
  | 'sandhi_join'
  | 'samasa'
  | 'subanta'
  | 'shabdabodha'
  | 'pratyahara'
  | 'alankara'
  | 'sankhya'
  | 'rule_trace'
  | 'pad_full';

export interface EngineRequest {
  id?: string | number;
  mode: EngineMode;
  input: string;
  input2?: string;
  samasaType?: SamasaTypeId;
}

const grammarEngine = new ShastraGrammarEngine();

export function runEngine(req: EngineRequest): Record<string, unknown> {
  const input = req.input.normalize('NFC').trim();
  switch (req.mode) {
    case 'grammar':
      return {
        verified: true,
        engine: 'ShastraGrammarEngine',
        data: grammarEngine.auditVerse('BRIDGE_INPUT', input),
      };
    case 'chandas':
      return {
        verified: true,
        engine: 'chandasDetector',
        data: analyzeShloka(input),
      };
    case 'sandhi_split':
      return {
        verified: true,
        engine: 'sandhiSplitter',
        data: splitSandhiWord(input),
      };
    case 'sandhi_join': {
      const w2 = (req.input2 ?? '').normalize('NFC').trim();
      return {
        verified: true,
        engine: 'paniniSandhiSamasaEngine',
        data: {
          fast: joinSandhiWords(input, w2),
          detailed: synthesizeSandhi(input, w2),
        },
      };
    }
    case 'samasa':
      return {
        verified: true,
        engine: 'paniniSandhiSamasaEngine',
        data: synthesizeSamasa({
          samasaType: req.samasaType ?? 'tatpurusha',
          subType: 'standard',
          purvaInput: input,
          uttaraInput: (req.input2 ?? '').normalize('NFC').trim(),
        }),
      };
    case 'subanta':
      return {
        verified: true,
        engine: 'paniniSubantaEngine',
        data: analyzeUnknownSubantaForm(input),
      };
    case 'shabdabodha':
      return {
        verified: true,
        engine: 'paniniShabdabodhaEngine',
        data: analyzeSanskritSentence(input),
      };
    case 'pratyahara':
      return {
        verified: true,
        engine: 'pratyaharaEngine',
        data: resolvePratyahara(input),
      };
    case 'alankara':
      return {
        verified: true,
        engine: 'paniniShabdabodhaEngine.detectShabdaAlankara',
        data: detectShabdaAlankara(input),
      };
    case 'sankhya':
      return {
        verified: true,
        engine: 'paniniShabdabodhaEngine.numberToSanskrit',
        data: numberToSanskrit(input),
      };
    case 'rule_trace':
      return {
        verified: true,
        engine: 'paniniRuleCore',
        data: traceSandhiWithCompetition(input, (req.input2 ?? '').normalize('NFC').trim()),
      };
    case 'pad_full':
      return {
        verified: true,
        engine: 'gurukulam-pad-full',
        data: {
          chandas: analyzeShloka(input),
          grammar: grammarEngine.auditVerse('PAD_INPUT', input),
          shabdabodha: analyzeSanskritSentence(input),
          alankara: detectShabdaAlankara(input),
        },
      };
    default:
      return { verified: false, error: `Unknown engine mode: ${String(req.mode)}` };
  }
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes('--oneshot')) {
    const modeIdx = args.indexOf('--mode');
    const inIdx = args.indexOf('--input');
    const in2Idx = args.indexOf('--input2');
    const mode = (modeIdx >= 0 ? args[modeIdx + 1] : 'grammar') as EngineMode;
    const input = inIdx >= 0 ? args[inIdx + 1] ?? '' : '';
    const input2 = in2Idx >= 0 ? args[in2Idx + 1] : undefined;
    process.stdout.write(JSON.stringify(runEngine({ mode, input, input2 })) + '\n');
    return;
  }

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed) as EngineRequest;
      const result = runEngine(req);
      process.stdout.write(JSON.stringify({ id: req.id ?? null, ok: true, result }) + '\n');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stdout.write(JSON.stringify({ id: null, ok: false, error: msg }) + '\n');
    }
  });
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  process.argv[1].endsWith('engine_bridge.ts');

if (isDirectRun) {
  main();
}
