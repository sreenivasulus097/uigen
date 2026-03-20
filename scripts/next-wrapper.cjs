#!/usr/bin/env node

// Wrapper around the Next.js CLI that fixes NODE_OPTIONS before execution.
//
// Dynatrace OneAgent (and similar APM tools) inject short flags like
// "-r <path>" into the global NODE_OPTIONS environment variable.
// Next.js parses and re-serialises NODE_OPTIONS, converting the short
// "-r" flag into "--r=<path>", which Node.js rejects with:
//   "--r= is not allowed in NODE_OPTIONS"
//
// This wrapper normalises short flags to their long forms before Next.js
// ever sees them.

const SHORT_TO_LONG = {
  r: 'require',
  e: 'eval',
  p: 'print',
  C: 'conditions',
};

if (process.env.NODE_OPTIONS) {
  // Replace -<short> <value> with --<long> <value>
  process.env.NODE_OPTIONS = process.env.NODE_OPTIONS.replace(
    /(?:^|\s)-([rReCp])\s+(\S+)/g,
    (_, flag, value) => ` --${SHORT_TO_LONG[flag] || flag} ${value}`
  ).trim();
}

// Now load and run the real Next.js CLI
require('next/dist/bin/next');
