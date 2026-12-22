// The data/*.json stores: read one (fallback when missing or unreadable) and write one, creating its folder.
// atomic writes a temp file and renames it over, so a crash mid-write can't leave half a file.
const fs = require('fs');
const path = require('path');

const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
function writeJson(file, value, { atomic = false, mode } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const out = atomic ? file + '.tmp' : file;
  fs.writeFileSync(out, JSON.stringify(value), mode ? { mode } : undefined);
  if (atomic) fs.renameSync(out, file);
}
module.exports = { readJson, writeJson };
