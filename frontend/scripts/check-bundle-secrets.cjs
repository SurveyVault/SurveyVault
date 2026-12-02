'use strict';

const fs = require('node:fs');
const path = require('node:path');

const distDir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist'));
if (!fs.existsSync(distDir)) {
  console.error('Bundle check failed: dist directory not found.');
  process.exit(1);
}

const patterns = [
  { label: 'private key', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { label: 'service account', regex: /"type"\s*:\s*"service_account"/ },
  { label: 'cashfree secret key', regex: /cf_sk_[A-Za-z0-9]{16,}/ },
  { label: 'stripe live secret key', regex: /sk_live_[A-Za-z0-9]{16,}/ },
  { label: 'bearer credential', regex: /Bearer\s+[A-Za-z0-9._-]{24,}/ },
];

const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(fullPath);
    else if (/\.(js|css|html|map|json)$/i.test(entry.name)) files.push(fullPath);
  }
}
walk(distDir);

let findings = 0;
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of patterns) {
    if (pattern.regex.test(content)) {
      findings += 1;
      console.error(`Bundle check finding: ${path.relative(distDir, file)} contains ${pattern.label}.`);
    }
  }
}

if (findings > 0) {
  console.error(`Bundle check failed: ${findings} secret-like pattern(s) found.`);
  process.exit(1);
}
console.log(`Bundle check passed: ${files.length} built files scanned; no values printed.`);
