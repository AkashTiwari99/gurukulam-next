import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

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
      if (specifier === 'next/link') {
        return {
          __esModule: true,
          default: (props: { readonly href: string; readonly children?: React.ReactNode; readonly className?: string }) =>
            React.createElement('a', { href: props.href, className: props.className }, props.children),
        };
      }
      const localPath = resolveLocalModulePath(specifier, absPath);
      if (localPath) return loadModule(localPath);
      return nodeRequire(specifier);
    };

    const fn = new Function(
      'exports',
      'require',
      'module',
      '__filename',
      '__dirname',
      transpiled,
    ) as (
      exports: Record<string, unknown>,
      require: (id: string) => unknown,
      module: { exports: Record<string, unknown> },
      filename: string,
      dirname: string,
    ) => void;

    const mod = { exports: moduleExports };
    fn(moduleExports, localRequire, mod, absPath, path.dirname(absPath));
    cache.set(absPath, mod.exports);
    return mod.exports;
  };

  return loadModule;
}

describe('Panini Studio GUI & SSR contracts', () => {
  const loadModule = createTsxModuleLoader();

  it('renders SanskritRichText without raw markup tags and converts Devanagari sutra refs to clickable buttons', () => {
    const { SanskritRichText } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/SanskritRichText.tsx'),
    ) as {
      readonly SanskritRichText: React.ComponentType<{
        readonly text: string;
        readonly formatOut: (v: string) => string;
        readonly onSelectSutra?: (id: string) => void;
      }>;
    };

    const html = renderToStaticMarkup(
      React.createElement(SanskritRichText, {
        text: '<<हलन्त्यम्>> [[८.१.१]] <hl>पदम्</hl> <v>वार्त्तिकम्</v>',
        formatOut: (v: string) => v,
        onSelectSutra: () => {},
      }),
    );

    expect(html).not.toContain('<<');
    expect(html).not.toContain('[[');
    expect(html).not.toContain('<hl>');
    expect(html).not.toContain('<v>');
    expect(html).toContain('<button');
    expect(html).toContain('>8.1.1</button>');
    expect(html).toContain('हलन्त्यम्');
    expect(html).toContain('पदम्');
    expect(html).toContain('वार्त्तिकम्');
  });

  it('renders PaniniStudioPanel via SSR with accessible tablist, tabpanel, and zero micro-text slop', () => {
    const { PaniniStudioPanel } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/PaniniStudioPanel.tsx'),
    ) as {
      readonly PaniniStudioPanel: React.ComponentType<{ readonly isActiveTab: boolean }>;
    };

    const html = renderToStaticMarkup(
      React.createElement(PaniniStudioPanel, { isActiveTab: true }),
    );

    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Panini Studio Modes"');
    expect(html).toContain('Word &amp; Compare');
    expect(html).toContain('Dhātu &amp; Sanādi');
    expect(html).toContain('Sandhi &amp; Samāsa');
    expect(html).toContain('Taddhita &amp; Nāmadhātu');
    expect(html).toContain('Vākyānvaya &amp; Kāraka');
    expect(html).toContain('Praśnottarī (Practice)');
    expect(html).not.toContain('Vidyut');
    expect(html).not.toContain('Śābdabodha');
    expect(html).not.toContain('SanskritAbhyas');
    expect(html).toContain('Śāstra &amp; Kaumudī Library');
    expect(html).toContain('role="tab"');
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain('aria-labelledby="studio-tab-word"');
    expect(html).toContain('aria-label="Paradigm class template"');
    expect(html).toContain('बालक (रामवत्)');
    expect(html).toContain('Sūtra Dock (6.1.77)');
    expect(html).not.toContain('IAST (Roman) (IAST)');
    expect(html).not.toContain('text-[10px]');
    expect(html).not.toContain('text-[11px]');
  });

  it('renders AbhyasaDrillsView in Focus Drill mode with progress bar and review toggle', () => {
    const { AbhyasaDrillsView } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/TaddhitaAndAbhyasaPanel.tsx'),
    ) as {
      readonly AbhyasaDrillsView: React.ComponentType<{
        readonly formatOut: (v: string) => string;
        readonly onSelectSutra: (sutraId: string) => void;
      }>;
    };

    const html = renderToStaticMarkup(
      React.createElement(AbhyasaDrillsView, {
        formatOut: (v: string) => v,
        onSelectSutra: () => {},
      }),
    );

    expect(html).toContain('Question 1 of');
    expect(html).toContain('View All (');
    expect(html).toContain('Next Question');
    expect(html).not.toContain('text-[10px]');
  });

  it('renders AshtadhyayiTreeExplorer with dual Ashtadhyayi & Fundamentals trees and sutra-only reading toggle', () => {
    const { AshtadhyayiTreeExplorer } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/AshtadhyayiTreeExplorer.tsx'),
    ) as {
      readonly AshtadhyayiTreeExplorer: React.ComponentType<{
        readonly formatOut: (v: string) => string;
        readonly selectedSutraId: string;
        readonly onSelectSutraId: (id: string) => void;
        readonly onJumpToMode: (m: 'word' | 'dhatu' | 'sandhi' | 'pratyahara' | 'shastra' | 'course') => void;
      }>;
    };

    const html = renderToStaticMarkup(
      React.createElement(AshtadhyayiTreeExplorer, {
        formatOut: (v: string) => v,
        selectedSutraId: '6.1.77',
        onSelectSutraId: () => {},
        onJumpToMode: () => {},
      }),
    );

    expect(html).toContain('Tree 1 · Complete Aṣṭādhyāyī');
    expect(html).toContain('Tree 2 · Fundamentals, Techniques &amp; Śāstra Files');
    expect(html).toContain('Sūtra + Gloss');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('14 Māheśvara Sūtrāṇi');
    expect(html).toContain('Open Pratyāhāra &amp; Śikṣā Lab');
    expect(html).not.toContain('text-[10px]');
  });

  it('renders VyakaranaHubClient with all 7 unified tabs and strictly separated verse-only Chandas', () => {
    const { WorkbenchProvider } = loadModule(
      path.resolve(process.cwd(), 'src/context/WorkbenchContext.tsx'),
    ) as {
      readonly WorkbenchProvider: React.ComponentType<{ readonly children?: React.ReactNode }>;
    };
    const { VyakaranaHubClient } = loadModule(
      path.resolve(process.cwd(), 'src/components/vyakarana/VyakaranaHubClient.tsx'),
    ) as {
      readonly VyakaranaHubClient: React.ComponentType;
    };

    const html = renderToStaticMarkup(
      React.createElement(WorkbenchProvider, null, React.createElement(VyakaranaHubClient)),
    );

    expect(html).toContain('Back to Library');
    expect(html).toContain('href="/library"');
    expect(html).toContain('पाणिनि स्टूडियो');
    expect(html).toContain('शास्त्र-ग्रन्थागार');
    expect(html).toContain('नियम-शिक्षक व व्याकरण');
    expect(html).toContain('छन्द (पद्यमात्रम्)');
    expect(html).toContain('छन्द केवल पद्य (श्लोक) पर लागू होता है — गद्य पर नहीं।');
    expect(html).toContain('स्मृति-अभ्यास');
    expect(html).toContain('वैदिक कीबोर्ड');
    expect(html).toContain('लिपि परिवर्तन');
    expect(html).not.toContain('href="/tools');
    expect(html).not.toContain('href="/pad');
    expect(html).not.toContain('href="/abhyasa');
    expect(html).not.toContain('href="/keyboard');
  });

  it('cleans stray Tattvabodhini svara quote marks and repairs halantyam 1.3.1 SK course ref to 1.3.3', () => {
    const { cleanCommentaryText } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/LiveSutraInspector.tsx'),
    ) as {
      readonly cleanCommentaryText: (raw: string) => string;
    };
    const { fixKnownSkLessonRefs } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/SkCourseTab.tsx'),
    ) as {
      readonly fixKnownSkLessonRefs: (raw: string) => string;
    };

    expect(cleanCommentaryText('वक्ष्यति-॒स्थानत आन्तर्या॑दिति')).toBe('वक्ष्यति-स्थानत आन्तर्यादिति');
    expect(cleanCommentaryText('सुपां सुलु॑ गिति')).toBe('सुपां सुलु गिति');
    expect(fixKnownSkLessonRefs('<<हलन्त्यम्>> [[1.3.1]] (आवृत्तयोः प्रथमम्)')).toBe(
      '<<हलन्त्यम्>> [[1.3.3]] (आवृत्तयोः प्रथमम्)',
    );

    const { SanskritRichText } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/SanskritRichText.tsx'),
    ) as {
      readonly SanskritRichText: React.ComponentType<{
        readonly text: string;
        readonly formatOut: (v: string) => string;
      }>;
    };
    const citHtml = renderToStaticMarkup(
      React.createElement(SanskritRichText, {
        text: 'सहेः साडः सः <{SK335}> तथा <{LSK12}> <a href="https://example.org/test">फिट्-सूत्रम्</a>',
        formatOut: (v: string) => v,
      }),
    );
    expect(citHtml).toContain('Siddhānta Kaumudī');
    expect(citHtml).toContain('Laghu Siddhānta Kaumudī');
    expect(citHtml).not.toContain('335');
    expect(citHtml).not.toContain('12');
    expect(citHtml).not.toContain('<a ');
    expect(citHtml).toContain('फिट्-सूत्रम्');
  });

  it('strips stray dollar, hash, OCR-split matra, and backtick markers in SanskritRichText', () => {
    const { SanskritRichText } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/SanskritRichText.tsx'),
    ) as {
      readonly SanskritRichText: React.ComponentType<{
        readonly text: string;
        readonly formatOut: (v: string) => string;
      }>;
    };

    const html = renderToStaticMarkup(
      React.createElement(SanskritRichText, {
        text: '{$ {!974 रभ!} राभस्ये$} निप#आतितम् पाठ#ए इत #इ `न बहुव्रीहौ` ॥ * ॥',
        formatOut: (v: string) => v,
      }),
    );

    expect(html).not.toContain('$');
    expect(html).not.toContain('#');
    expect(html).not.toContain('{!');
    expect(html).not.toContain('!}');
    expect(html).not.toContain('`');
    expect(html).toContain('निपातितम्');
    expect(html).toContain('पाठे');
    expect(html).toContain('इति');
    expect(html).toContain('974 रभ');
  });

  it('exposes all-ages controls in Panini Studio without stray dollar or hash text', () => {
    const { PaniniStudioPanel } = loadModule(
      path.resolve(process.cwd(), 'src/components/tools/PaniniStudioPanel.tsx'),
    ) as {
      readonly PaniniStudioPanel: React.ComponentType<{ readonly isActiveTab: boolean }>;
    };

    const studioHtml = renderToStaticMarkup(
      React.createElement(PaniniStudioPanel, { isActiveTab: true }),
    );
    expect(studioHtml).toContain('सरल शुरुआत');
    expect(studioHtml).toContain('बड़ा अक्षर');
    const studioVisibleText = studioHtml.replace(/<[^>]+>/g, '');
    expect(studioVisibleText).not.toContain('$');
    expect(studioVisibleText).not.toContain('#');
  });

  it('renders ShlokaDiagnosticCard metadata pills for extended Chandas catalog via SSR', () => {
    const catalog = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/chandas-data/meters.json'), 'utf-8'),
    ) as Record<string, unknown>;
    const { ShlokaDiagnosticCard } = loadModule(
      path.resolve(process.cwd(), 'src/components/ShlokaDiagnosticCard.tsx'),
    ) as {
      readonly ShlokaDiagnosticCard: React.ComponentType<{
        readonly text: string;
        readonly proofreadMode?: boolean;
        readonly extendedCatalog?: Record<string, unknown> | null;
      }>;
    };

    const html = renderToStaticMarkup(
      React.createElement(ShlokaDiagnosticCard, {
        text: 'सूर्याश्वैर्यदि मः सजौ सततगाः शार्दूलविक्रीडितम्\nसूर्याश्वैर्यदि मः सजौ सततगाः शार्दूलविक्रीडितम् ।\nसूर्याश्वैर्यदि मः सजौ सततगाः शार्दूलविक्रीडितम्\nसूर्याश्वैर्यदि मः सजौ सततगाः शार्दूलविक्रीडितम् ॥',
        proofreadMode: true,
        extendedCatalog: catalog,
      }),
    );
    expect(html).toContain('Shardulavikridita');
    expect(html).toContain('अतिधृतिः');
    expect(html).toContain('मसजसततग');
    expect(html).toContain('Vrittaratnakara 3.101');
  });
});
