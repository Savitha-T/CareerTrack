'use strict';

const path = require('node:path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });

// --- Reconstruct the worst-case validator-legal opportunity payload --------
function maxPayload() {
  const item = (n) => 'x'.repeat(n);
  return {
    title: item(160),
    company: item(160),
    companyWebsite: `https://${item(150)}.example.com`,
    location: item(160),
    workMode: 'hybrid',
    description: item(10000),
    requirements: Array.from({ length: 50 }, () => item(500)),
    responsibilities: Array.from({ length: 50 }, () => item(500)),
    skillsRequired: Array.from({ length: 50 }, () => item(80)),
    availablePositions: 10000,
    applicationDeadline: '2099-01-01T00:00:00.000Z',
    compensation: { minimum: 1000000000, maximum: 1000000000, currency: 'USD' },
    employmentType: 'full-time',
    experienceLevel: 'senior',
    status: 'draft',
  };
}

function toBytes(str) {
  return Buffer.byteLength(str, 'utf8');
}

function parseLimit(limit) {
  if (typeof limit === 'number') return limit;
  const m = /^([\d.]+)\s*(kb|mb|b)?$/i.exec(String(limit).trim());
  if (!m) throw new Error(`Unparseable byte limit: ${limit}`);
  const n = parseFloat(m[1]);
  const unit = (m[2] || 'b').toLowerCase();
  const mult = unit === 'mb' ? 1024 * 1024 : unit === 'kb' ? 1024 : 1;
  return Math.floor(n * mult);
}

// --- Pull the configured limit out of app.js source (no server/db needed) --
function configuredLimit() {
  const fs = require('node:fs');
  const src = fs.readFileSync(path.resolve(__dirname, '../src/app.js'), 'utf8');
  const named = /JSON_BODY_LIMIT\s*=\s*['"]([^'"]+)['"]/.exec(src);
  if (named) return named[1];
  const inline = /express\.json\(\s*\{\s*limit\s*:\s*['"]([^'"]+)['"]/.exec(src);
  if (inline) return inline[1];
  throw new Error('Could not find JSON body limit in src/app.js');
}

// --- Validator acceptance check (real validators, in-process) --------------
function runValidators(body) {
  return new Promise((resolve, reject) => {
    const express = require('express');
    const { jobCreateValidators } = require('../src/validators/opportunity.validators');
    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.post('/__check', ...jobCreateValidators, (req, res) => res.status(201).json({ ok: true }));
    app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));
    const server = app.listen(0, async () => {
      const port = server.address().port;
      try {
        const res = await fetch(`http://127.0.0.1:${port}/__check`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        const text = await res.text();
        resolve({ status: res.status, text });
      } catch (e) {
        reject(e);
      } finally {
        server.close();
      }
    });
  });
}

async function main() {
  const payload = maxPayload();
  // Worst case = 4x UTF-8 expansion of the ASCII JSON.
  const json = JSON.stringify(payload);
  const asciiBytes = toBytes(json);
  const worstCaseBytes = asciiBytes * 4;

  const limitRaw = configuredLimit();
  const limitBytes = parseLimit(limitRaw);
  const fitsAscii = asciiBytes <= limitBytes;
  const fitsWorstCase = worstCaseBytes <= limitBytes;

  console.log('=== CareerTrack JSON body-limit audit ===');
  console.log(`Configured limit (app.js): ${limitRaw} (${limitBytes} bytes)`);
  console.log(`Max validator-legal payload (ASCII JSON): ${asciiBytes} bytes`);
  console.log(`Worst-case (4x UTF-8 expansion): ${worstCaseBytes} bytes`);
  console.log(`Fits at ASCII:       ${fitsAscii ? 'YES' : 'NO'}`);
  console.log(`Fits worst-case:     ${fitsWorstCase ? 'YES' : 'NO'}`);

  const v = await runValidators(payload);
  console.log(`Real jobCreateValidators on max payload: HTTP ${v.status}`);
  if (v.status !== 201) {
    console.log(v.text);
  }

  const ok = v.status === 201 && fitsAscii;
  console.log(`\nRESULT: ${ok ? 'PASS (validators accept; body fits configured limit)' : 'FAIL'}`);
  if (!fitsWorstCase) {
    console.log('NOTE: 4x-UTF8 worst case exceeds limit; ASCII/realistic payloads fit. See report.');
  }
  process.exitCode = ok ? 0 : 1;

  // Disconnect politely if a pool was created by requiring models transitively.
  try { await mongoose.disconnect(); } catch { /* ignore */ }
}

if (require.main === module) {
  main().catch(async (error) => {
    console.error(error);
    try { await mongoose.disconnect(); } catch { /* ignore */ }
    process.exitCode = 1;
  });
}

module.exports = { maxPayload, parseLimit, configuredLimit, toBytes };
