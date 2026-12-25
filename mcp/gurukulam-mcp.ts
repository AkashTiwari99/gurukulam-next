#!/usr/bin/env npx tsx
/**
 * Gurukulam Pure Paninian Rule-Engine MCP Server (stdio, JSON-RPC 2.0)
 *
 * ZERO static DB dump dependency — derives every answer directly from
 * Gurukulam's deterministic Ashtadhyayi rule engines:
 *   1. rule_trace_competition (why winning sutra fired + which competing sutras were blocked)
 *   2. sandhi_samasa          (deterministic sandhi split/join & samasa synthesis)
 *   3. subanta_analyze        (deterministic nominal declension reverse analyzer)
 *   4. pratyahara_resolve     (Maheshvara Sutra interval resolver 1.1.71)
 *   5. chandas_scan           (deterministic prosody scanner)
 *   6. grammar_audit          (deterministic Paninian ShastraGrammarEngine)
 *   7. shabdabodha_analyze    (sentence anvaya, karaka, alankara, sankhya)
 */

import readline from 'node:readline';

import { runEngine, type EngineMode } from '../backend/engine_bridge';

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface McpToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const TOOLS: readonly McpToolDef[] = [
  {
    name: 'rule_trace_competition',
    description:
      'Explain WHY a winning Ashtadhyayi rule fired AND which competing rules were blocked (apavada, tripadi purvatrasiddham, abhiya, or unmet condition).',
    inputSchema: {
      type: 'object',
      properties: {
        word1: { type: 'string' },
        word2: { type: 'string' },
      },
      required: ['word1', 'word2'],
    },
  },
  {
    name: 'sandhi_samasa',
    description: 'Deterministic Paninian sandhi split, sandhi join, or samasa synthesis.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['sandhi_split', 'sandhi_join', 'samasa'] },
        input: { type: 'string' },
        input2: { type: 'string' },
      },
      required: ['mode', 'input'],
    },
  },
  {
    name: 'subanta_analyze',
    description: 'Deterministic reverse morphological analysis of an inflected Sanskrit nominal (subanta) form.',
    inputSchema: {
      type: 'object',
      properties: { word: { type: 'string' } },
      required: ['word'],
    },
  },
  {
    name: 'pratyahara_resolve',
    description: 'Resolve any Maheshvara Sutra pratyahara (1.1.71) including dual-ṇ disambiguation.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
  },
  {
    name: 'chandas_scan',
    description: 'Deterministic Sanskrit prosody (chandas/meter) analysis with laghu-guru pattern and diagnostics.',
    inputSchema: {
      type: 'object',
      properties: { verse: { type: 'string' } },
      required: ['verse'],
    },
  },
  {
    name: 'grammar_audit',
    description: 'Deterministic Paninian sandhi, orthography, and morphology audit using ShastraGrammarEngine.',
    inputSchema: {
      type: 'object',
      properties: { verse: { type: 'string' } },
      required: ['verse'],
    },
  },
  {
    name: 'shabdabodha_analyze',
    description: 'Deterministic sentence anvaya, karaka roles (including liṭ perfect verbs), alankara, and sankhya.',
    inputSchema: {
      type: 'object',
      properties: { sentence: { type: 'string' } },
      required: ['sentence'],
    },
  },
];

function handleToolCall(name: string, args: Record<string, unknown>): Record<string, unknown> {
  switch (name) {
    case 'rule_trace_competition':
      return runEngine({
        mode: 'rule_trace',
        input: String(args.word1 ?? ''),
        input2: String(args.word2 ?? ''),
      });
    case 'sandhi_samasa':
      return runEngine({
        mode: (args.mode as EngineMode) ?? 'sandhi_split',
        input: String(args.input ?? ''),
        input2: args.input2 !== undefined ? String(args.input2) : undefined,
      });
    case 'subanta_analyze':
      return runEngine({ mode: 'subanta', input: String(args.word ?? '') });
    case 'pratyahara_resolve':
      return runEngine({ mode: 'pratyahara', input: String(args.query ?? '') });
    case 'chandas_scan':
      return runEngine({ mode: 'chandas', input: String(args.verse ?? '') });
    case 'grammar_audit':
      return runEngine({ mode: 'grammar', input: String(args.verse ?? '') });
    case 'shabdabodha_analyze':
      return runEngine({ mode: 'shabdabodha', input: String(args.sentence ?? '') });
    default:
      return { verified: false, error: `Unknown tool: ${name}` };
  }
}

function send(obj: Record<string, unknown>): void {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req: JsonRpcRequest;
  try {
    req = JSON.parse(trimmed) as JsonRpcRequest;
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  const id = req.id ?? null;
  if (req.method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'gurukulam-panini-rule-mcp', version: '2.0.0' },
      },
    });
    return;
  }
  if (req.method === 'notifications/initialized') return;
  if (req.method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} });
    return;
  }
  if (req.method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    return;
  }
  if (req.method === 'tools/call') {
    const params = req.params ?? {};
    const toolName = String(params.name ?? '');
    const toolArgs = (params.arguments as Record<string, unknown> | undefined) ?? {};
    try {
      const data = handleToolCall(toolName, toolArgs);
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
          isError: data.verified === false,
        },
      });
    } catch (err) {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify({ verified: false, error: String(err) }) }],
          isError: true,
        },
      });
    }
    return;
  }
  if (id !== null) {
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${req.method}` } });
  }
});
