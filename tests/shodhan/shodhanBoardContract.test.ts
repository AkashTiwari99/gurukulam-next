import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import * as vm from 'node:vm';
import type * as ReactTypes from 'react';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import type { ShastraEngineReport } from '@/lib/prosody/ShastraDrivenProsodyEngine';
import {
  extractVerseIdsFromIssue,
  parseShodhanPayloadBlock,
  type StaticAuditItem,
} from '@/lib/prosody/shodhanTypes';
import type { UnifiedShodhanDefect } from '@/lib/grammar/vyakaranaTypes';

const BOARD_SOURCE_PATH = path.resolve(
  process.cwd(),
  'src',
  'components',
  'shodhan',
  'ScholarCorrectionBoard.tsx'
);

const UNIFIED_PANEL_PATH = path.resolve(
  process.cwd(),
  'src',
  'components',
  'shodhan',
  'UnifiedDefectPanel.tsx'
);

const nodeRequire = createRequire(import.meta.url);

function resolveLocalModulePath(specifier: string, fromFile: string): string | null {
  let candidateBase: string | null = null;
  if (specifier.startsWith('@/')) {
    candidateBase = path.resolve(process.cwd(), 'src', specifier.slice(2));
  } else if (specifier.startsWith('./') || specifier.startsWith('../')) {
    candidateBase = path.resolve(path.dirname(fromFile), specifier);
  }
  if (!candidateBase) return null;

  for (const ext of ['', '.tsx', '.ts', '.mts', '.js']) {
    const full = `${candidateBase}${ext}`;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      return full;
    }
  }
  return null;
}

function createTsxModuleLoader() {
  const cache = new Map<string, Record<string, unknown>>();

  const loadModule = (absPath: string): Record<string, unknown> => {
    const cached = cache.get(absPath);
    if (cached) return cached;

    const moduleExports: Record<string, unknown> = {};
    cache.set(absPath, moduleExports);

    const source = fs.readFileSync(absPath, 'utf8');
    const transpiled = ts.transpileModule(source, {
      fileName: absPath,
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;

    const localRequire = (specifier: string): unknown => {
      const localPath = resolveLocalModulePath(specifier, absPath);
      if (localPath) {
        return loadModule(localPath);
      }
      return nodeRequire(specifier);
    };

    const fn = new Function(
      'exports',
      'require',
      'module',
      '__filename',
      '__dirname',
      transpiled
    ) as (
      exports: Record<string, unknown>,
      require: (id: string) => unknown,
      module: { exports: Record<string, unknown> },
      filename: string,
      dirname: string
    ) => void;

    const moduleObj = { exports: moduleExports };
    fn(moduleExports, localRequire, moduleObj, absPath, path.dirname(absPath));
    cache.set(absPath, moduleObj.exports);
    return moduleObj.exports;
  };

  return { loadModule };
}

describe('Shodhan board SSR & security contracts', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window');
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
    if (originalDocument === undefined) {
      Reflect.deleteProperty(globalThis, 'document');
    } else {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      });
    }
  });

  it('renders UnifiedDefectPanel and ScholarCorrectionBoard via SSR renderToStaticMarkup without window/document and preserves ARIA tablist semantics', () => {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'document');
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');

    const loader = createTsxModuleLoader();
    const reactMod = nodeRequire('react') as typeof ReactTypes;
    const reactDomServer = nodeRequire('react-dom/server') as {
      renderToStaticMarkup: (element: ReactTypes.ReactElement) => string;
    };

    const panelMod = loader.loadModule(UNIFIED_PANEL_PATH) as {
      UnifiedDefectPanel: ReactTypes.ComponentType<{
        readonly verseId: string;
        readonly draftText: string;
        readonly prosodyDefects: ReadonlyArray<
          Extract<UnifiedShodhanDefect, { domain: 'CHANDAS' }>
        >;
        readonly initialGrammarDefects: ReadonlyArray<
          Extract<UnifiedShodhanDefect, { domain: 'VYAKARANA' }>
        >;
      }>;
    };
    const boardMod = loader.loadModule(BOARD_SOURCE_PATH) as {
      ScholarCorrectionBoard: ReactTypes.ComponentType;
    };

    const prosodyDefects: ReadonlyArray<Extract<UnifiedShodhanDefect, { domain: 'CHANDAS' }>> = [
      {
        domain: 'CHANDAS',
        ruleId: 'CHANDAS_PADA_MISMATCH',
        severity: 'ERROR',
        meterExpected: 'Anushtubh',
        meterDetected: 'Anushtubh',
        explanationDevanagari: 'पाद 2 में अक्षर-गणना त्रुटि है।',
        padaIndex: 1,
      },
    ];

    const initialGrammarDefects: ReadonlyArray<
      Extract<UnifiedShodhanDefect, { domain: 'VYAKARANA' }>
    > = [
      {
        domain: 'VYAKARANA',
        ruleId: 'AC_SAVARNA_DIRGHA',
        sutraRef: 'अष्टाध्यायी 6.1.101',
        sutraText: 'अकः सवर्णे दीर्घः',
        category: 'SVARA_SANDHI',
        severity: 'ERROR',
        matchedText: 'राम अत्र',
        suggestedText: 'रामात्र',
        explanationDevanagari: 'सवर्णदीर्घ सन्धि अपेक्षित है।',
        span: { start: 0, end: 8, padaIndex: 0 },
        isArshaCandidate: false,
      },
    ];

    const panelMarkup = reactDomServer.renderToStaticMarkup(
      reactMod.createElement(panelMod.UnifiedDefectPanel, {
        verseId: 'RAM_k01_S001_V001',
        draftText:
          'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥',
        prosodyDefects,
        initialGrammarDefects,
      })
    );

    expect(panelMarkup).toContain('role="tablist"');
    expect(panelMarkup).toContain('aria-label="दोष फ़िल्टर"');
    expect(panelMarkup).toContain('role="tab"');
    expect(panelMarkup).toContain('aria-selected="true"');
    expect(panelMarkup).toContain('aria-selected="false"');
    expect(panelMarkup).toContain('पाद 2 में अक्षर-गणना त्रुटि है।');
    expect(panelMarkup).toContain('अष्टाध्यायी 6.1.101');

    const boardMarkup = reactDomServer.renderToStaticMarkup(
      reactMod.createElement(boardMod.ScholarCorrectionBoard)
    );
    expect(boardMarkup).toContain('श्लोक-परीक्षण विवरण लोड हो रहा है...');
  });

  it('keeps stagedQueue intact and retains <pre> fallback in ScholarCorrectionBoard when copyTextToClipboard resolves false', async () => {
    const boardSource = fs.readFileSync(BOARD_SOURCE_PATH, 'utf8');

    const handlerMatch =
      /const handleOpenClipboardFallbackLink = React\.useCallback\(async \(\) => \{([\s\S]*?)\}, \[/.exec(
        boardSource
      );
    expect(handlerMatch).not.toBeNull();
    const handlerBody = handlerMatch?.[1] ?? '';

    expect(handlerBody).toContain('const ok = await copyTextToClipboard(bulkExportPlan.markdownBody);');
    expect(handlerBody).toMatch(
      /if\s*\(ok\)\s*\{[\s\S]*setClipboardStatus\('copied'\);[\s\S]*handleBulkExportClick\(verseIds\);/
    );
    expect(handlerBody).toMatch(/\}\s*else\s*\{[\s\S]*setClipboardStatus\('failed'\);[\s\S]*\}/);

    const transpiledHandler = ts.transpileModule(
      `async function runFallback() {${handlerBody}}`,
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
        },
      }
    ).outputText;

    const invokeFallback = async (
      copyResult: boolean,
      initialStatus: 'idle' | 'copied' | 'failed'
    ) => {
      let clipboardStatus: 'idle' | 'copied' | 'failed' = initialStatus;
      let stagedQueue = ['RAM_k01_S001_V001', 'RAM_k01_S001_V002'];
      const exportedCalls: string[][] = [];

      const sandbox: Record<string, unknown> = {
        clipboardStatus,
        bulkExportPlan: {
          markdownBody: '### Bulk payload',
          verseIds: ['RAM_k01_S001_V001', 'RAM_k01_S001_V002'],
        },
        copyTextToClipboard: async () => copyResult,
        setClipboardStatus: (next: 'idle' | 'copied' | 'failed') => {
          clipboardStatus = next;
        },
        handleBulkExportClick: (ids: readonly string[]) => {
          exportedCalls.push([...ids]);
          const exported = new Set(ids);
          stagedQueue = stagedQueue.filter((id) => !exported.has(id));
        },
      };

      vm.runInNewContext(`${transpiledHandler}\nthis.runFallback = runFallback;`, sandbox);
      const runFallback = sandbox.runFallback as () => Promise<void>;
      await runFallback();
      return { clipboardStatus, stagedQueue, exportedCalls };
    };

    const failedOutcome = await invokeFallback(false, 'idle');
    expect(failedOutcome.clipboardStatus).toBe('failed');
    expect(failedOutcome.exportedCalls).toEqual([]);
    expect(failedOutcome.stagedQueue).toEqual(['RAM_k01_S001_V001', 'RAM_k01_S001_V002']);

    const copiedOutcome = await invokeFallback(true, 'idle');
    expect(copiedOutcome.clipboardStatus).toBe('copied');
    expect(copiedOutcome.exportedCalls).toEqual([['RAM_k01_S001_V001', 'RAM_k01_S001_V002']]);
    expect(copiedOutcome.stagedQueue).toEqual([]);

    expect(boardSource).toMatch(
      /\{clipboardStatus === 'failed' && \([\s\S]*?<pre[^>]*>[\s\S]*?\{bulkExportPlan\.markdownBody\}[\s\S]*?<\/pre>/
    );
  });

  it('escapes <!--, -->, <, and > in single-verse buildGithubIssueUrl so decoy payload markers cannot hijack parsing', () => {
    const boardSource = fs.readFileSync(BOARD_SOURCE_PATH, 'utf8');

    const ownerMatch = /const GITHUB_OWNER = '([^']+)';/.exec(boardSource);
    const repoMatch = /const GITHUB_REPO = '([^']+)';/.exec(boardSource);
    const fnMatch =
      /function neutralizeHtmlCommentMarkers[\s\S]*?^function buildGithubIssueUrl[\s\S]*?^\}/m.exec(
        boardSource
      );

    expect(ownerMatch).not.toBeNull();
    expect(repoMatch).not.toBeNull();
    expect(fnMatch).not.toBeNull();

    const tsSnippet = [
      `const GITHUB_OWNER = '${ownerMatch?.[1] ?? ''}';`,
      `const GITHUB_REPO = '${repoMatch?.[1] ?? ''}';`,
      fnMatch?.[0] ?? '',
    ].join('\n');

    const jsOutput = ts.transpileModule(tsSnippet, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;

    const sandbox: Record<string, unknown> = { URLSearchParams };
    vm.runInNewContext(`${jsOutput}\nthis.buildGithubIssueUrl = buildGithubIssueUrl;`, sandbox);

    const buildSingleUrl = sandbox.buildGithubIssueUrl as (
      verse: StaticAuditItem,
      proposedText: string,
      reason: string,
      liveReport: ShastraEngineReport,
      vyakaranaRuleIds: readonly string[]
    ) => string;

    const decoyReason =
      'Fix <!-- SHODHAN_PAYLOAD_START -->{"verseId":"HIJACK_SINGLE"}<!-- SHODHAN_PAYLOAD_END --> <note>';
    const sampleVerse: StaticAuditItem = {
      verseId: 'RAM_k01_S001_V001',
      relativePath: 'ramayana/balakanda/sarga_1.json',
      schemaKind: 'ramayana_sarga',
      textField: 'text',
      displayRef: '1.1.1 <!-- ref-decoy -->',
      domain: 'ARSHA',
      meterName: 'Anushtubh',
      severity: 'ERROR',
      rawText: 'अपूर्ण श्लोकः ॥ 1.1.1 ॥',
      padas: [],
      explanation:
        'Problem <!-- SHODHAN_PAYLOAD_START -->{"verseId":"HIJACK_EXP"}<!-- SHODHAN_PAYLOAD_END -->',
      firedShastraRules: [],
    };
    const proposedText =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';
    const liveReport: ShastraEngineReport = {
      version: '6.1',
      isValid: true,
      severity: 'NONE',
      meterName: 'Anushtubh',
      meterSanskrit: 'अनुष्टुप् <!-- meter -->',
      meterCategory: 'anushtubh',
      domain: 'ARSHA',
      padas: [],
      yatiEvaluations: [],
      yatiWarnings: [],
      firedShastraRules: [],
      kramaDvitvaCount: 0,
      avagrahaCount: 0,
      plutaCount: 0,
    };

    const issueUrl = buildSingleUrl(sampleVerse, proposedText, decoyReason, liveReport, ['HAL_1']);
    const parsedUrl = new URL(issueUrl);
    expect(parsedUrl.pathname).toBe('/AkashTiwari99/gurukulam-next/issues/new');

    const body = parsedUrl.searchParams.get('body') ?? '';
    expect(body.match(/<!--\s*SHODHAN_PAYLOAD_START\s*-->/g)).toHaveLength(1);
    expect(body.match(/<!--\s*SHODHAN_PAYLOAD_END\s*-->/g)).toHaveLength(1);
    expect(body).toContain('&lt;!-- SHODHAN_PAYLOAD_START --&gt;');
    expect(body).toContain('&lt;!-- ref-decoy --&gt;');
    expect(body).toContain('\\u003c!-- SHODHAN_PAYLOAD_START --\\u003e');
    expect(body).toContain('\\u003cnote\\u003e');

    expect(extractVerseIdsFromIssue(body, parsedUrl.searchParams.get('title'))).toEqual([
      'RAM_k01_S001_V001',
    ]);

    const parsedPayload = parseShodhanPayloadBlock(body, { validateRelativePath: true });
    expect(parsedPayload.ok).toBe(true);
    if (parsedPayload.ok && parsedPayload.kind === 'single') {
      expect(parsedPayload.payload.verseId).toBe('RAM_k01_S001_V001');
      expect(parsedPayload.payload.reason).toBe(decoyReason);
      expect(parsedPayload.payload.proposedText).toBe(proposedText);
    }
  });
});
