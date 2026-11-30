const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const CACHE_DIR = path.join(__dirname, '..', 'cache');

async function ensureCacheDir() {
  await fsp.mkdir(CACHE_DIR, { recursive: true });
}

function getCacheFilePath(docId) {
  // Sanitizamos el ID para evitar cualquier riesgo de path traversal
  const safeId = String(docId).replace(/[^0-9]/g, '');
  return path.join(CACHE_DIR, `${safeId}.pdf`);
}

async function getCachedPdf(docId) {
  const filePath = getCacheFilePath(docId);
  try {
    const stats = await fsp.stat(filePath);
    if (stats.isFile() && stats.size > 0) {
      return filePath;
    }
    return null;
  } catch {
    return null;
  }
}

async function savePdfToCache(docId, pdfBuffer) {
  await ensureCacheDir();
  const filePath = getCacheFilePath(docId);
  const tempPath = `${filePath}.${Date.now()}.tmp`;

  // Escritura atómica para evitar archivos corruptos si ocurre un error a mitad
  await fsp.writeFile(tempPath, pdfBuffer);
  await fsp.rename(tempPath, filePath);

  return filePath;
}

function createReadStream(filePath) {
  return fs.createReadStream(filePath);
}

module.exports = {
  ensureCacheDir,
  getCachedPdf,
  savePdfToCache,
  createReadStream
};