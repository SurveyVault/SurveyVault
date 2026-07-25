const fs = require('fs');
const path = require('path');

const filesToProcess = [
  'c:/Users/ravik/Downloads/SurveyVault_Updated/client/src/components/client/ServiceRequestModal.jsx',
  'c:/Users/ravik/Downloads/SurveyVault_Updated/client/src/pages/client/Requests.jsx'
];

const replacements = [
  { regex: /bg-amber-400/g, to: 'bg-inactive' },
  { regex: /text-amber-500/g, to: 'text-inactive' },
  { regex: /bg-amber-50/g, to: 'bg-inactive/10' },
  { regex: /border-amber-400/g, to: 'border-inactive' },
  { regex: /border-amber-200/g, to: 'border-inactive/30' },
  { regex: /ring-amber-400/g, to: 'ring-inactive' },
  { regex: /bg-emerald-500/g, to: 'bg-active' },
  { regex: /text-emerald-500/g, to: 'text-active' },
  { regex: /bg-emerald-100/g, to: 'bg-active/20' },
  { regex: /bg-emerald-50/g, to: 'bg-active/10' },
  { regex: /text-slate-500/g, to: 'text-muted-foreground' },
  { regex: /text-slate-400/g, to: 'text-muted-foreground/80' },
  { regex: /bg-slate-50/g, to: 'bg-muted' },
  { regex: /bg-slate-100/g, to: 'bg-muted' },
  { regex: /border-slate-200/g, to: 'border-border' },
  { regex: /border-slate-100/g, to: 'border-border/50' },
];

filesToProcess.forEach(file => {
  if (fs.existsSync(file)) {
    let content = fs.readFileSync(file, 'utf8');
    replacements.forEach(r => {
      content = content.replace(r.regex, r.to);
    });
    fs.writeFileSync(file, content);
    console.log(`Processed ${file}`);
  } else {
    console.log(`File not found: ${file}`);
  }
});
