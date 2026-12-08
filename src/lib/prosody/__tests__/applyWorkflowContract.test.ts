import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vm from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { applyCorrectionsFromIssueBody } from '../../../../scripts/applyIssueCorrection';

const WORKFLOW_PATH = path.resolve(
  process.cwd(),
  '.github',
  'workflows',
  'apply-approved-shodhan.yml'
);

function getSection(yamlText: string, topLevelKey: string): string {
  const lines = yamlText.split(/\r?\n/);
  const startIdx = lines.findIndex((line) => line === `${topLevelKey}:` || line.startsWith(`${topLevelKey}: `));
  if (startIdx === -1) return '';
  const collected: string[] = [lines[startIdx]];
  for (let i = startIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^[A-Za-z0-9_-]+:/.test(line)) {
      break;
    }
    collected.push(line);
  }
  return collected.join('\n');
}

function getJobSection(jobsSection: string, jobName: string): string {
  const lines = jobsSection.split(/\r?\n/);
  const startIdx = lines.findIndex((line) => line === `  ${jobName}:`);
  if (startIdx === -1) return '';
  const collected: string[] = [lines[startIdx]];
  for (let i = startIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^  [A-Za-z0-9_-]+:/.test(line)) {
      break;
    }
    collected.push(line);
  }
  return collected.join('\n');
}

function extractGithubScriptBody(workflowText: string): string {
  const lines = workflowText.split(/\r?\n/);
  const scriptHeaderIdx = lines.findIndex((line) => /^\s+script:\s*\|/.test(line));
  if (scriptHeaderIdx === -1) {
    throw new Error('Could not find "script: |" block in apply-approved-shodhan.yml');
  }
  const headerIndent = lines[scriptHeaderIdx].search(/\S/);
  const bodyLines: string[] = [];
  let minBodyIndent = Number.POSITIVE_INFINITY;

  for (let i = scriptHeaderIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') {
      bodyLines.push('');
      continue;
    }
    const indent = line.search(/\S/);
    if (indent <= headerIndent) {
      break;
    }
    minBodyIndent = Math.min(minBodyIndent, indent);
    bodyLines.push(line);
  }

  return bodyLines
    .map((line) => (line.length >= minBodyIndent ? line.slice(minBodyIndent) : line))
    .join('\n');
}

describe('apply-approved-shodhan.yml workflow contract', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  const workflowText = fs.readFileSync(WORKFLOW_PATH, 'utf8');
  const onSection = getSection(workflowText, 'on');
  const concurrencySection = getSection(workflowText, 'concurrency');
  const jobsSection = getSection(workflowText, 'jobs');
  const applyJobSection = getJobSection(jobsSection, 'apply-correction');
  const deployPagesJobSection = getJobSection(jobsSection, 'deploy-pages');
  const scriptBody = extractGithubScriptBody(workflowText);

  it('triggers on issues (labeled) and workflow_dispatch with dry_run input', () => {
    expect(onSection).toMatch(/^\s+issues:\s*$/m);
    expect(onSection).toMatch(/^\s+types:\s*\[labeled\]\s*$/m);
    expect(onSection).toMatch(/^\s+workflow_dispatch:\s*$/m);
    expect(onSection).toMatch(/^\s+dry_run:\s*$/m);
  });

  it('uses a static concurrency group with cancel-in-progress: false and no issue-number interpolation', () => {
    expect(concurrencySection).toMatch(/group:\s*apply-shodhan-orgin_main/);
    expect(concurrencySection).toMatch(/cancel-in-progress:\s*false/);
    expect(concurrencySection).not.toContain('github.event.issue.number');
  });

  it('gates apply-correction job on workflow_dispatch || issues without case-sensitive label check in job if:', () => {
    const ifMatch = /^\s+if:\s*(.+)$/m.exec(applyJobSection);
    expect(ifMatch).not.toBeNull();
    const jobIf = ifMatch?.[1]?.trim() ?? '';
    expect(jobIf).toBe("github.event_name == 'workflow_dispatch' || github.event_name == 'issues'");
    expect(jobIf).not.toContain('approved');
  });

  it('never interpolates untrusted issue body or title in workflow YAML and executes script via ISSUE_BODY_FILE + REPORT_JSON_PATH', () => {
    expect(workflowText).not.toMatch(/\$\{\{\s*github\.event\.issue\.body/);
    expect(workflowText).not.toMatch(/\$\{\{\s*github\.event\.issue\.title/);
    expect(workflowText).not.toContain('ISSUE_BODY:');

    // Script parses cleanly as an async body in Node
    expect(() => new vm.Script(`(async () => {\n${scriptBody}\n})`)).not.toThrow();

    expect(scriptBody).toContain('ISSUE_BODY_FILE');
    expect(scriptBody).toContain('REPORT_JSON_PATH');
    expect(scriptBody).toMatch(
      /try\s*\{[\s\S]*execFileSync\(\s*'npx'\s*,\s*\[\s*'tsx'\s*,\s*'scripts\/applyIssueCorrection\.ts'\s*\][\s\S]*\}\s*catch\s*\(/
    );
    expect(scriptBody).toContain('!fs.existsSync(reportJsonPath)');
  });

  it('paginates unfiltered open issues, normalizes labels case/whitespace-safely, and sweeps ascending by issue.number', () => {
    // Unfiltered state: 'open' pagination (no labels: 'approved' API filter)
    const paginateMatch = /github\.paginate\(\s*github\.rest\.issues\.listForRepo\s*,\s*\{([\s\S]*?)\}\s*\)/.exec(
      scriptBody
    );
    expect(paginateMatch).not.toBeNull();
    const paginateArgs = paginateMatch?.[1] ?? '';
    expect(paginateArgs).toMatch(/state:\s*'open'/);
    expect(paginateArgs).not.toMatch(/\blabels\s*:/);

    // Label normalization & ascending sort
    expect(scriptBody).toContain('.trim().toLowerCase()');
    expect(scriptBody).toMatch(/\.sort\(\s*\(a,\s*b\)\s*=>\s*a\.number\s*-\s*b\.number\s*\)/);

    // Evaluate label eligibility helper directly against edge cases (label order, casing, whitespace, exclusions, PRs)
    const helperMatch = /function getNormalizedLabels[\s\S]*?^function escapeCell/m.exec(scriptBody);
    expect(helperMatch).not.toBeNull();
    const helperCode = helperMatch?.[0].replace(/function escapeCell[\s\S]*$/, '') ?? '';
    const sandbox: Record<string, unknown> = {};
    vm.runInNewContext(
      `${helperCode}\nthis.isEligibleApprovedIssue = isEligibleApprovedIssue;`,
      sandbox
    );
    const isEligible = sandbox.isEligibleApprovedIssue as (issue: unknown) => boolean;

    expect(
      isEligible({
        number: 10,
        state: 'open',
        labels: [{ name: ' Approved ' }, { name: 'SHODHAN' }],
      })
    ).toBe(true);
    expect(
      isEligible({
        number: 11,
        state: 'open',
        labels: ['shodhan', 'approved'],
      })
    ).toBe(true);
    expect(
      isEligible({
        number: 12,
        state: 'open',
        pull_request: { url: 'https://example.com/pull/12' },
        labels: [{ name: 'shodhan' }, { name: 'approved' }],
      })
    ).toBe(false);
    for (const blocker of ['applied', 'duplicate', 'invalid', 'wontfix', 'needs-review']) {
      expect(
        isEligible({
          number: 13,
          state: 'open',
          labels: [{ name: 'shodhan' }, { name: 'approved' }, { name: blocker }],
        })
      ).toBe(false);
    }
    expect(
      isEligible({
        number: 14,
        state: 'open',
        labels: [{ name: 'shodhan' }],
      })
    ).toBe(false);
  });

  it('rebases before regenerating audits/search-index, retries push, and performs post-push mutations', () => {
    const fetchIdx = scriptBody.indexOf("['fetch', 'origin', 'orgin_main']");
    const rebaseIdx = scriptBody.indexOf("['rebase', 'origin/orgin_main']");
    const prosodyIdx = scriptBody.indexOf("['run', 'audit:prosody']");
    const grammarIdx = scriptBody.indexOf("['tsx', 'scripts/auditGrammar.ts']");
    const searchIdx = scriptBody.indexOf("['run', 'build:search-index']");
    const pushIdx = scriptBody.indexOf("['push', 'origin', 'HEAD:orgin_main']");
    const phaseCIdx = scriptBody.indexOf('// Phase C:');

    expect(fetchIdx).toBeGreaterThan(-1);
    expect(rebaseIdx).toBeGreaterThan(fetchIdx);
    expect(prosodyIdx).toBeGreaterThan(rebaseIdx);
    expect(grammarIdx).toBeGreaterThan(prosodyIdx);
    expect(searchIdx).toBeGreaterThan(grammarIdx);
    expect(pushIdx).toBeGreaterThan(searchIdx);
    expect(phaseCIdx).toBeGreaterThan(pushIdx);
    expect(scriptBody).toContain('maxAttempts = 5');
    expect(scriptBody).toContain("'--hard', preRegenHead");
  });

  it('handles PARTIAL_APPLIED, FAILED, ALREADY_APPLIED, duplicate closure, and preserves deploy-pages job', () => {
    // PARTIAL_APPLIED & FAILED -> needs-review + remove approved
    expect(scriptBody).toContain("report.overallStatus === 'PARTIAL_APPLIED'");
    expect(scriptBody).toContain("addLabelsSafe(issue.number, ['needs-review'])");
    expect(scriptBody).toContain('removeApprovedLabelsSafe(issue)');

    // ALREADY_APPLIED & superseded duplicate handling
    expect(scriptBody).toContain("report.overallStatus === 'ALREADY_APPLIED'");
    expect(scriptBody).toContain("addLabelsSafe(issue.number, ['duplicate'])");
    expect(scriptBody).toContain("state_reason: 'not_planned'");
    expect(scriptBody).toContain('supersededByIssueNumber');
    expect(scriptBody).toContain('closedIssueNumbers');

    // deploy-pages job preserved
    expect(deployPagesJobSection).toMatch(/^\s+needs:\s*apply-correction\s*$/m);
    expect(deployPagesJobSection).toMatch(
      /^\s+if:\s*needs\.apply-correction\.outputs\.changed\s*==\s*'true'\s*$/m
    );
    expect(deployPagesJobSection).toContain('actions/deploy-pages@v4');
  });

  it('empirically stages content/-prefixed modifiedFiles, commits, and pushes cleanly in a temp bare remote + clone', () => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gurukulam_wf_git_e2e_'));
    tempDirs.push(tmpBase);

    const bareRemote = path.join(tmpBase, 'remote.git');
    const seedRepo = path.join(tmpBase, 'seed');
    const workClone = path.join(tmpBase, 'clone');

    execFileSync('git', ['init', '--bare', bareRemote], { stdio: 'pipe' });
    execFileSync('git', ['clone', bareRemote, seedRepo], { stdio: 'pipe' });
    execFileSync('git', ['checkout', '-b', 'orgin_main'], { cwd: seedRepo, stdio: 'pipe' });
    execFileSync('git', ['config', 'user.name', 'Test Seed'], { cwd: seedRepo, stdio: 'pipe' });
    execFileSync('git', ['config', 'user.email', 'seed@example.com'], {
      cwd: seedRepo,
      stdio: 'pipe',
    });

    const relContentPath = 'ramayana/balakanda/sarga_1.json';
    const seedFile = path.join(seedRepo, 'content', relContentPath);
    fs.mkdirSync(path.dirname(seedFile), { recursive: true });
    const brokenVerse = 'अपूर्ण श्लोकः ॥ 1.1.1 ॥';
    const fixedVerse =
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';
    fs.writeFileSync(
      seedFile,
      JSON.stringify(
        {
          kanda: 'balakanda',
          sarga: 1,
          verses: [
            {
              id: 'RAM_k01_S001_V001',
              type: 'shloka',
              number: '1.1.1',
              text: brokenVerse,
            },
          ],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );
    execFileSync('git', ['add', '--', 'content/ramayana/balakanda/sarga_1.json'], {
      cwd: seedRepo,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'chore: seed corpus'], { cwd: seedRepo, stdio: 'pipe' });
    execFileSync('git', ['push', '-u', 'origin', 'orgin_main'], { cwd: seedRepo, stdio: 'pipe' });

    execFileSync('git', ['clone', '--branch', 'orgin_main', bareRemote, workClone], {
      stdio: 'pipe',
    });
    execFileSync('git', ['config', 'user.name', 'github-actions[bot]'], {
      cwd: workClone,
      stdio: 'pipe',
    });
    execFileSync(
      'git',
      ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com'],
      { cwd: workClone, stdio: 'pipe' }
    );

    const issueBody = `<!-- SHODHAN_PAYLOAD_START -->\n\`\`\`json\n${JSON.stringify({
      schemaVersion: 2,
      kind: 'bulk-shodhan',
      items: [
        {
          verseId: 'RAM_k01_S001_V001',
          relativePath: relContentPath,
          schemaKind: 'ramayana_sarga',
          textField: 'text',
          originalText: brokenVerse,
          proposedText: fixedVerse,
        },
      ],
    })}\n\`\`\`\n<!-- SHODHAN_PAYLOAD_END -->`;

    const report = applyCorrectionsFromIssueBody(issueBody, workClone);
    expect(report.overallStatus).toBe('APPLIED');
    expect(report.modifiedFiles).toEqual([relContentPath]);

    // Extract the exact repo-relative staging transform from the workflow script and execute it
    const stagingSnippetMatch =
      /const repoRelativeFiles = report\.modifiedFiles\.map\([\s\S]*?\);/.exec(scriptBody);
    expect(stagingSnippetMatch).not.toBeNull();
    const sandbox: Record<string, unknown> = { report, path };
    vm.runInNewContext(
      `${stagingSnippetMatch?.[0] ?? ''}\nthis.repoRelativeFiles = repoRelativeFiles;`,
      sandbox
    );
    const repoRelativeFiles = sandbox.repoRelativeFiles as string[];
    expect(repoRelativeFiles).toEqual(['content/ramayana/balakanda/sarga_1.json']);

    execFileSync('git', ['add', '--', ...repoRelativeFiles], {
      cwd: workClone,
      stdio: 'pipe',
    });
    const staged = execFileSync('git', ['diff', '--cached', '--name-only'], {
      cwd: workClone,
      encoding: 'utf8',
    }).trim();
    expect(staged).toBe('content/ramayana/balakanda/sarga_1.json');

    execFileSync(
      'git',
      ['commit', '-m', 'fix(shodhan): apply verified verse correction (#14, 1 items)'],
      { cwd: workClone, stdio: 'pipe' }
    );
    execFileSync('git', ['push', 'origin', 'HEAD:orgin_main'], {
      cwd: workClone,
      stdio: 'pipe',
    });

    const remoteShow = execFileSync(
      'git',
      ['--git-dir', bareRemote, 'show', 'orgin_main:content/ramayana/balakanda/sarga_1.json'],
      { encoding: 'utf8' }
    );
    const remoteJson = JSON.parse(remoteShow) as { verses: Array<{ text: string }> };
    expect(remoteJson.verses[0].text).toBe(fixedVerse);
  });

  it('workflow extractVerseIdsFromIssue filters [\\r\\n\\0] verseIds and prefers the last valid SHODHAN_PAYLOAD block over earlier decoy markers', () => {
    const extractorMatch =
      /const TITLE_RE =[\s\S]*?^function getNormalizedLabels/m.exec(scriptBody);
    expect(extractorMatch).not.toBeNull();
    const extractorCode =
      extractorMatch?.[0].replace(/function getNormalizedLabels[\s\S]*$/, '') ?? '';

    const sandbox: Record<string, unknown> = {};
    vm.runInNewContext(
      `${extractorCode}\nthis.extractVerseIdsFromIssue = extractVerseIdsFromIssue;`,
      sandbox
    );
    const wfExtractVerseIds = sandbox.extractVerseIdsFromIssue as (
      body?: string | null,
      title?: string | null
    ) => string[];

    // 1. Filters out CR, LF, NUL control characters from bulk and single payloads
    const bulkWithControlChars = [
      '<!-- SHODHAN_PAYLOAD_START -->',
      '```',
      JSON.stringify({
        schemaVersion: 2,
        kind: 'bulk-shodhan',
        items: [
          { verseId: 'RAM_k01\nINJECT' },
          { verseId: 'RAM_k01\rINJECT' },
          { verseId: 'RAM_k01\0INJECT' },
          { verseId: 'RAM_k01_S001_V005' },
        ],
      }),
      '```',
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    expect(wfExtractVerseIds(bulkWithControlChars, '[पाठ-शोधन] FALLBACK_ID')).toEqual([
      'RAM_k01_S001_V005',
    ]);

    for (const badSingle of ['RAM\nX', 'RAM\rX', 'RAM\0X']) {
      const singleBody = `<!-- SHODHAN_PAYLOAD_START -->\n${JSON.stringify({
        verseId: badSingle,
      })}\n<!-- SHODHAN_PAYLOAD_END -->`;
      expect(wfExtractVerseIds(singleBody, '')).toEqual([]);
      expect(wfExtractVerseIds(singleBody, '[पाठ-शोधन] SAFE_FALLBACK')).toEqual([
        'SAFE_FALLBACK',
      ]);
    }

    // 2. Prefers the authoritative last valid SHODHAN_PAYLOAD block over decoy markers in prose
    const bodyWithDecoy = [
      'Prose decoy: <!-- SHODHAN_PAYLOAD_START -->',
      JSON.stringify({ verseId: 'DECOY_V1' }),
      '<!-- SHODHAN_PAYLOAD_END -->',
      '',
      'Unclosed marker: <!-- SHODHAN_PAYLOAD_START --> prose',
      '',
      '<!-- SHODHAN_PAYLOAD_START -->',
      '```',
      JSON.stringify({
        schemaVersion: 2,
        kind: 'bulk-shodhan',
        items: [{ verseId: 'RAM_k02_S001_V001' }, { verseId: 'RAM_k02_S001_V002' }],
      }),
      '```',
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    expect(wfExtractVerseIds(bodyWithDecoy, '')).toEqual([
      'RAM_k02_S001_V001',
      'RAM_k02_S001_V002',
    ]);

    // 3. If trailing block is malformed JSON, falls back to earlier valid block
    const bodyWithMalformedTrailing = [
      '<!-- SHODHAN_PAYLOAD_START -->',
      JSON.stringify({ verseId: 'RAM_k02_S001_V009' }),
      '<!-- SHODHAN_PAYLOAD_END -->',
      '<!-- SHODHAN_PAYLOAD_START -->\n{not json\n<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    expect(wfExtractVerseIds(bodyWithMalformedTrailing, '')).toEqual(['RAM_k02_S001_V009']);
  });
});
