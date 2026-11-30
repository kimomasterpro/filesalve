const { chromium } = require('playwright');

const DEFAULT_TIMEOUT = 60000;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Extrae el documento desde su vista embebida y devuelve un Buffer PDF.
 * @param {string} docId
 * @returns {Promise<Buffer>}
 */
async function extractDocumentPdf(docId) {
  let browser;

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });

    const context = await browser.newContext({
      userAgent: USER_AGENT,
      viewport: { width: 1280, height: 900 },
      locale: 'es-ES'
    });

    const page = await context.newPage();
    page.setDefaultTimeout(DEFAULT_TIMEOUT);

    const embedUrl = `https://www.scribd.com/embeds/${docId}/content`;
    const response = await page.goto(embedUrl, {
      waitUntil: 'domcontentloaded',
      timeout: DEFAULT_TIMEOUT
    });

    if (!response) {
      throw Object.assign(new Error('No se recibió respuesta del servidor de origen.'), {
        statusCode: 502
      });
    }

    if (response.status() === 404) {
      throw Object.assign(new Error('El documento no existe o fue eliminado.'), {
        statusCode: 404
      });
    }

    if (response.status() === 403 || response.status() === 401) {
      throw Object.assign(
        new Error('El documento es privado o el acceso fue bloqueado temporalmente.'),
        { statusCode: 403 }
      );
    }

    // Esperamos a que aparezca el contenedor principal o al menos una página
    await page
      .waitForSelector('.document_scroller, .outer_page', { timeout: 25000 })
      .catch(() => {
        throw Object.assign(
          new Error('No se pudo cargar el contenido del documento (puede ser privado o requerir captcha).'),
          { statusCode: 422 }
        );
      });

    // Scroll progresivo para activar el lazy loading de páginas, fuentes e imágenes
    await page.evaluate(async () => {
      const scroller =
        document.querySelector('.document_scroller') || document.scrollingElement || document.body;

      const step = 750;
      const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const maxSteps = 400; // Límite de seguridad para evitar bucles infinitos
      let currentStep = 0;
      let lastScrollTop = -1;

      while (currentStep < maxSteps) {
        const scrollHeight = scroller.scrollHeight;
        scroller.scrollTop += step;
        await delay(250);

        // Si llegamos al final y ya no avanza, terminamos
        if (scroller.scrollTop === lastScrollTop || scroller.scrollTop + scroller.clientHeight >= scrollHeight) {
          await delay(500);
          if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight) {
            break;
          }
        }
        lastScrollTop = scroller.scrollTop;
        currentStep++;
      }

      // Volvemos al inicio del documento
      scroller.scrollTop = 0;

      // Esperamos a que todas las imágenes visibles terminen de cargar
      const images = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        images.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
            setTimeout(resolve, 3000);
          });
        })
      );
    });

    // Limpieza del DOM y estilos CSS para exportación limpia a PDF
    await page.evaluate(() => {
      const selectorsToRemove = [
        '.toolbar_top',
        '.toolbar_bottom',
        '.mobile_overlay',
        '.promo',
        '.between_page_portal_root',
        '.auto__doc_page_webpack_doc_page_blur_promo',
        '[class*="promo"]',
        '[class*="banner"]',
        '[class*="overlay"]'
      ];

      selectorsToRemove.forEach((selector) => {
        document.querySelectorAll(selector).forEach((el) => el.remove());
      });

      // Eliminamos clases o estilos inline de desenfoque
      document.querySelectorAll('[class*="blurred"]').forEach((el) => {
        el.style.filter = 'none';
        el.style.webkitFilter = 'none';
        el.style.opacity = '1';
      });

      document.querySelectorAll('.text_layer span').forEach((span) => {
        if (getComputedStyle(span).color === 'rgba(0, 0, 0, 0)') {
          span.style.color = '#000';
          span.style.textShadow = 'none';
        }
      });

      // Inyectamos CSS específico para evitar cortes y contenedores con scroll oculto
      const style = document.createElement('style');
      style.textContent = `
        html, body, .document_scroller, .outer_page_container {
          height: auto !important;
          max-height: none !important;
          overflow: visible !important;
          position: static !important;
          background: #ffffff !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        .outer_page {
          margin: 0 auto !important;
          box-shadow: none !important;
          border: none !important;
          page-break-after: always !important;
          break-after: page !important;
        }
        .outer_page:last-of-type {
          page-break-after: auto !important;
          break-after: auto !important;
        }
        @media print {
          @page {
            margin: 0;
          }
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `;
      document.head.appendChild(style);
    });

    // Pausa breve para que el navegador aplique el reflow tras inyectar los estilos
    await page.waitForTimeout(400);

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' }
    });

    return pdfBuffer;
  } catch (err) {
    if (err.name === 'TimeoutError') {
      throw Object.assign(
        new Error('El documento tardó demasiado en responder (timeout de 60s).'),
        { statusCode: 504 }
      );
    }
    throw err;
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

module.exports = { extractDocumentPdf };