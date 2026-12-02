'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const cwd = path.resolve(__dirname, '..');
const eslintBin = path.join(
  cwd,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'eslint.cmd' : 'eslint',
);
const result = spawnSync(
  eslintBin,
  ['.', '--ext', 'js,jsx', '--report-unused-disable-directives', '--max-warnings', '0', '--format', 'json'],
  { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' },
);

let reports;
try {
  reports = JSON.parse(result.stdout || '[]');
} catch (error) {
  console.error('Unable to parse ESLint output.');
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}

const messages = reports.flatMap((report) => report.messages.map((message) => ({
  ...message,
  filePath: report.filePath,
})));
const errors = messages.filter((message) => message.severity === 2);
const warnings = messages.filter((message) => message.severity === 1);

console.error(`ESLint verification: ${errors.length} errors, ${warnings.length} warnings.`);

for (const message of errors) {
  const relativePath = path.relative(cwd, message.filePath).replace(/\\/g, '/');
  console.error(`ERROR ${relativePath}:${message.line}:${message.column} ${message.ruleId || 'fatal'} ${message.message}`);
}

if (warnings.length) {
  console.error('\nWarnings (reported separately; the strict --max-warnings 0 gate still fails while they remain):');
  const byRule = new Map();
  for (const message of warnings) {
    const ruleId = message.ruleId || 'fatal';
    if (!byRule.has(ruleId)) byRule.set(ruleId, []);
    byRule.get(ruleId).push(message);
  }
  for (const [ruleId, ruleWarnings] of [...byRule.entries()].sort((a, b) => b[1].length - a[1].length)) {
    console.error(`\n${ruleId} (${ruleWarnings.length})`);
    for (const message of ruleWarnings) {
      const relativePath = path.relative(cwd, message.filePath).replace(/\\/g, '/');
      console.error(`  ${relativePath}:${message.line}:${message.column} ${message.message}`);
    }
  }
}

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

if (result.stderr && !reports.length) {
  console.error(result.stderr.trim());
  process.exit(1);
}

process.exit(result.status === 0 ? 0 : 1);
