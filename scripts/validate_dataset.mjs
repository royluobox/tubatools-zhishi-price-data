import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const datasetPath = path.join(root, 'dataset.json');
const metaPath = path.join(root, 'meta.json');

function fail(message) {
  console.error('FAIL: ' + message);
  process.exit(1);
}

if (!fs.existsSync(datasetPath)) fail('dataset.json missing');
if (!fs.existsSync(metaPath)) fail('meta.json missing');

const raw = fs.readFileSync(datasetPath);
const dataset = JSON.parse(raw.toString('utf8'));
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

if (!dataset.attribution || !String(dataset.attribution).includes('芝士华莱士') ||
    !String(dataset.attribution).includes('显卡日报')) {
  fail('dataset attribution must name 芝士华莱士《显卡日报》');
}
if (dataset.attribution !== meta.attribution) fail('meta.attribution differs from dataset.attribution');
if (dataset.generatedAt !== meta.generatedAt) fail('meta.generatedAt differs from dataset.generatedAt');

const sha = crypto.createHash('sha256').update(raw).digest('hex');
if (meta.sha256 !== sha) fail(`meta.sha256 mismatch: expected ${meta.sha256}, got ${sha}`);
if (meta.bytes !== raw.length) fail(`meta.bytes mismatch: expected ${meta.bytes}, got ${raw.length}`);

if (!dataset.days || typeof dataset.days !== 'object') fail('days must be an object');
const dates = Object.keys(dataset.days).sort();
if (dates.length < 1) fail('days is empty');
if (meta.dayCount !== dates.length) fail(`meta.dayCount mismatch: ${meta.dayCount} vs ${dates.length}`);
if (meta.latestDate !== dates[dates.length - 1]) fail('meta.latestDate is not the latest day key');

const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const channelKeys = ['jd', 'taobao', 'pdd', 'xianyu'];
const sets = { gpu: new Set(), cpu: new Set(), memory: new Set(), storage: new Set() };
const rowsTotal = { gpu: 0, cpu: 0, memory: 0, storage: 0 };
let cpuDays = 0;
let memoryDays = 0;

for (const date of dates) {
  if (!dateRe.test(date)) fail(`invalid date key ${date}`);
  const day = dataset.days[date];
  if (!day || typeof day !== 'object') fail(`invalid day ${date}`);
  if (!day.source || !day.source.bvid || !day.source.url) fail(`${date}: missing source bvid/url`);
  const hasAny = ['gpu', 'cpu', 'memory', 'storage'].some(k => Array.isArray(day[k]) && day[k].length > 0);
  if (!hasAny) fail(`${date}: no price rows`);
  if (Array.isArray(day.cpu) && day.cpu.length > 0) cpuDays++;
  if (Array.isArray(day.memory) && day.memory.length > 0) memoryDays++;

  for (const table of ['gpu', 'cpu', 'memory', 'storage']) {
    const rows = Array.isArray(day[table]) ? day[table] : [];
    const seen = new Set();
    for (const row of rows) {
      if (!row || !row.modelId || !row.model) fail(`${date} ${table}: missing model identity`);
      if (seen.has(row.modelId)) fail(`${date} ${table}: duplicate modelId ${row.modelId}`);
      seen.add(row.modelId);
      sets[table].add(row.modelId);
      if (!(Number(row.dayLow) > 0)) fail(`${date} ${table} ${row.modelId}: invalid dayLow`);
      if ((table === 'gpu' || table === 'cpu') && !(Number(row.histLow) > 0)) {
        fail(`${date} ${table} ${row.modelId}: invalid histLow`);
      }
      if ((table === 'memory' || table === 'storage') && row.perGbPrice != null &&
          !(Number.isFinite(Number(row.perGbPrice)) && Number(row.perGbPrice) >= 0)) {
        fail(`${date} ${table} ${row.modelId}: invalid perGbPrice`);
      }
      if (!row.channels || typeof row.channels !== 'object') {
        fail(`${date} ${table} ${row.modelId}: missing channels`);
      }
      for (const key of Object.keys(row.channels)) {
        if (!channelKeys.includes(key)) fail(`${date} ${table} ${row.modelId}: unknown channel ${key}`);
        const ch = row.channels[key];
        if (!ch || typeof ch !== 'object') fail(`${date} ${table} ${row.modelId}: invalid channel ${key}`);
        if (ch.price != null && !(Number(ch.price) > 0)) fail(`${date} ${table} ${row.modelId}: bad ${key} price`);
        if (ch.delta != null && !Number.isFinite(Number(ch.delta))) fail(`${date} ${table} ${row.modelId}: bad ${key} delta`);
        if (ch.price == null && typeof ch.oos !== 'boolean') fail(`${date} ${table} ${row.modelId}: null ${key} quote without oos flag`);
      }
    }
    rowsTotal[table] += rows.length;
  }
}

for (const table of ['gpu', 'cpu', 'memory', 'storage']) {
  const cap = table[0].toUpperCase() + table.slice(1);
  const expectedModels = meta[`${table}Models`];
  const expectedRows = meta[`${table}Rows`];
  if (expectedModels != null && expectedModels !== sets[table].size) {
    fail(`meta.${table}Models mismatch: ${expectedModels} vs ${sets[table].size}`);
  }
  if (expectedRows != null && expectedRows !== rowsTotal[table]) {
    fail(`meta.${table}Rows mismatch: ${expectedRows} vs ${rowsTotal[table]}`);
  }
}

console.log(`OK dates=${dates.length} latest=${meta.latestDate} ` +
  `gpuModels=${sets.gpu.size} cpuModels=${sets.cpu.size} memoryModels=${sets.memory.size} storageModels=${sets.storage.size} ` +
  `gpuRows=${rowsTotal.gpu} cpuRows=${rowsTotal.cpu} memoryRows=${rowsTotal.memory} storageRows=${rowsTotal.storage} ` +
  `cpuDays=${cpuDays} memoryDays=${memoryDays} sha256=${sha}`);
