import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const datasetPath = path.join(root, 'dataset.json');
const metaPath = path.join(root, 'meta.json');

const buf = fs.readFileSync(datasetPath);
const ds = JSON.parse(buf.toString('utf8'));
const dates = Object.keys(ds.days || {}).sort();
const sets = { gpu: new Set(), cpu: new Set(), memory: new Set(), storage: new Set() };
const rows = { gpu: 0, cpu: 0, memory: 0, storage: 0 };
for (const date of dates) {
  const day = ds.days[date];
  for (const table of Object.keys(sets)) {
    const list = Array.isArray(day[table]) ? day[table] : [];
    rows[table] += list.length;
    for (const row of list) if (row?.modelId) sets[table].add(row.modelId);
  }
}
const meta = {
  generatedAt: ds.generatedAt,
  bytes: buf.length,
  sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  dayCount: dates.length,
  latestDate: dates[dates.length - 1] || '',
  gpuModels: sets.gpu.size,
  cpuModels: sets.cpu.size,
  memoryModels: sets.memory.size,
  storageModels: sets.storage.size,
  gpuRows: rows.gpu,
  cpuRows: rows.cpu,
  memoryRows: rows.memory,
  storageRows: rows.storage,
  attribution: ds.attribution,
  source: 'B站UP主 芝士华莱士《显卡日报》',
  updatedAt: new Date().toISOString(),
};
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(meta));
