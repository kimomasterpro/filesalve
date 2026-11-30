/**
 * Valida que el texto sea una URL válida de Scribd y extrae el ID numérico.
 * @param {string} rawUrl
 * @returns {{ valid: boolean, docId: string | null, error?: string }}
 */
function parseDocumentUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, docId: null, error: 'Debes proporcionar una URL.' };
  }

  const trimmed = rawUrl.trim();

  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname.toLowerCase().includes('scribd.com')) {
      return {
        valid: false,
        docId: null,
        error: 'El enlace debe pertenecer al dominio scribd.com.'
      };
    }
  } catch {
    return {
      valid: false,
      docId: null,
      error: 'El formato de la URL no es válido. Incluye https:// al inicio.'
    };
  }

  const regex = /scribd\.com\/(?:document|doc|embeds|presentation|read)\/(\d+)/i;
  const match = trimmed.match(regex);

  if (!match || !match[1]) {
    return {
      valid: false,
      docId: null,
      error: 'No se encontró un ID de documento válido en el enlace.'
    };
  }

  return { valid: true, docId: match[1] };
}

module.exports = { parseDocumentUrl };