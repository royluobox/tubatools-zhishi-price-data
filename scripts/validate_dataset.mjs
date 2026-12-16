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
const gpuModels = new Set();
const cpuModels = new Set();
let gpuRows = 0;
let cpuRows = 0;
let cpuDays = 0;

for (const date of dates) {
  if (!dateRe.test(date)) fail(`invalid date key ${date}`);
  const day = dataset.days[date];
  if (!day || typeof day !== 'object') fail(`invalid day ${date}`);
  if (!day.source || !day.source.bvid || !day.source.url) fail(`${date}: missing source bvid/url`);
  const gpu = Array.isArray(day.gpu) ? day.gpu : [];
  const cpu = Array.isArray(day.cpu) ? day.cpu : [];
  if (gpu.length === 0 && cpu.length === 0) fail(`${date}: no gpu/cpu rows`);
  if (cpu.length > 0) cpuDays++;
  for (const [table, rows, modelSet] of [['gpu', gpu, gpuModels], ['cpu', cpu, cpuModels]]) {
    const seen = new Set();
    for (const row of rows) {
      if (!row || !row.modelId || !row.model) fail(`${date} ${table}: missing model identity`);
      if (seen.has(row.modelId)) fail(`${date} ${table}: duplicate modelId ${row.modelId}`);
      seen.add(row.modelId);
      modelSet.add(row.modelId);
      if (!(Number(row.dayLow) > 0) || !(Number(row.histLow) > 0)) {
        fail(`${date} ${table} ${row.modelId}: invalid dayLow/histLow`);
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
  }
  gpuRows += gpu.length;
  cpuRows += cpu.length;
}

if (meta.gpuModels !== gpuModels.size) fail(`meta.gpuModels mismatch: ${meta.gpuModels} vs ${gpuModels.size}`);
if (meta.cpuModels !== cpuModels.size) fail(`meta.cpuModels mismatch: ${meta.cpuModels} vs ${cpuModels.size}`);
if (meta.gpuRows !== gpuRows) fail(`meta.gpuRows mismatch: ${meta.gpuRows} vs ${gpuRows}`);
if (meta.cpuRows !== cpuRows) fail(`meta.cpuRows mismatch: ${meta.cpuRows} vs ${cpuRows}`);

console.log(`OK dates=${dates.length} latest=${meta.latestDate} gpuModels=${gpuModels.size} cpuModels=${cpuModels.size} gpuRows=${gpuRows} cpuRows=${cpuRows} cpuDays=${cpuDays} sha256=${sha}`);
