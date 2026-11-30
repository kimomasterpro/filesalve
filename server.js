const path = require('path');
const express = require('express');
const cors = require('cors');

const { parseDocumentUrl } = require('./src/utils');
const {
  ensureCacheDir,
  getCachedPdf,
  savePdfToCache,
  createReadStream
} = require('./src/cache');
const { createConcurrencyQueue } = require('./src/queue');
const { extractDocumentPdf } = require('./src/scraper');

const PORT = process.env.PORT || 3000;
const MAX_CONCURRENT_BROWSERS = Number(process.env.MAX_CONCURRENT || 2);

const app = express();
const queue = createConcurrencyQueue(MAX_CONCURRENT_BROWSERS);
const inFlightRequests = new Map();

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Endpoint de estado del servidor y cola
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    queue: queue.getStats()
  });
});

// Endpoint principal de extracción y descarga
app.post('/api/descargar', async (req, res) => {
  const { url } = req.body || {};
  const { valid, docId, error } = parseDocumentUrl(url);

  if (!valid) {
    return res.status(400).json({ error });
  }

  try {
    // 1. Verificar si ya existe en caché local
    const cachedPath = await getCachedPdf(docId);
    if (cachedPath) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="documento_${docId}.pdf"`);
      res.setHeader('X-Cache', 'HIT');
      return createReadStream(cachedPath).pipe(res);
    }

    // 2. Evitar duplicar trabajo si el mismo documento ya está en proceso
    let processingPromise = inFlightRequests.get(docId);
    if (!processingPromise) {
      processingPromise = queue
        .run(async () => {
          console.log(`[Scraper] Procesando documento ID: ${docId}`);
          const pdfBuffer = await extractDocumentPdf(docId);
          await savePdfToCache(docId, pdfBuffer);
          console.log(`[Scraper] Documento ${docId} guardado en caché.`);
          return pdfBuffer;
        })
        .finally(() => {
          inFlightRequests.delete(docId);
        });

      inFlightRequests.set(docId, processingPromise);
    }

    const pdfBuffer = await processingPromise;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="documento_${docId}.pdf"`);
    res.setHeader('X-Cache', 'MISS');
    return res.send(pdfBuffer);
  } catch (err) {
    console.error(`[Error docId=${docId}]:`, err.message);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      error: err.message || 'Ocurrió un error interno al procesar el documento.'
    });
  }
});

async function start() {
  await ensureCacheDir();
  app.listen(PORT, () => {
    console.log(`DocExtractor corriendo en http://localhost:${PORT}`);
    console.log(`Límite de navegadores simultáneos: ${MAX_CONCURRENT_BROWSERS}`);
  });
}

start().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});