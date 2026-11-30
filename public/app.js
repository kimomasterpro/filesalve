const form = document.getElementById('extractForm');
const urlInput = document.getElementById('urlInput');
const clearBtn = document.getElementById('clearBtn');
const submitBtn = document.getElementById('submitBtn');
const btnText = document.getElementById('btnText');

const statusBox = document.getElementById('statusBox');
const statusMessage = document.getElementById('statusMessage');
const errorBox = document.getElementById('errorBox');
const errorMessage = document.getElementById('errorMessage');
const successBox = document.getElementById('successBox');
const successMessage = document.getElementById('successMessage');

let progressTimer = null;

function toggleClearButton() {
  clearBtn.classList.toggle('hidden', urlInput.value.trim().length === 0);
}

urlInput.addEventListener('input', toggleClearButton);

clearBtn.addEventListener('click', () => {
  urlInput.value = '';
  toggleClearButton();
  hideAlerts();
  urlInput.focus();
});

function hideAlerts() {
  statusBox.classList.add('hidden');
  errorBox.classList.add('hidden');
  successBox.classList.add('hidden');
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  urlInput.disabled = isLoading;
  clearBtn.disabled = isLoading;
  btnText.textContent = isLoading ? 'Procesando...' : 'Descargar PDF';

  if (isLoading) {
    hideAlerts();
    statusBox.classList.remove('hidden');

    const stages = [
      'Analizando enlace y verificando caché...',
      'Cargando páginas del documento...',
      'Limpiando formato y compilando el PDF...',
      'Casi listo, los documentos extensos pueden tardar hasta 1 minuto...'
    ];

    let index = 0;
    statusMessage.textContent = stages[index];

    progressTimer = setInterval(() => {
      index = Math.min(index + 1, stages.length - 1);
      statusMessage.textContent = stages[index];
    }, 5000);
  } else {
    clearInterval(progressTimer);
    statusBox.classList.add('hidden');
  }
}

function showError(msg) {
  hideAlerts();
  errorMessage.textContent = msg;
  errorBox.classList.remove('hidden');
}

function showSuccess(msg) {
  hideAlerts();
  successMessage.textContent = msg;
  successBox.classList.remove('hidden');
}

function getFilenameFromHeaders(headers) {
  const disposition = headers.get('Content-Disposition');
  if (disposition) {
    const match = disposition.match(/filename="?([^"]+)"?/i);
    if (match && match[1]) return match[1];
  }
  return 'documento.pdf';
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const url = urlInput.value.trim();

  if (!url) {
    showError('Por favor pega un enlace válido.');
    return;
  }

  setLoading(true);

  try {
    const response = await fetch('/api/descargar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `Error del servidor (HTTP ${response.status}).`);
    }

    const cacheStatus = response.headers.get('X-Cache');
    const filename = getFilenameFromHeaders(response.headers);
    const blob = await response.blob();

    const objectUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(objectUrl);

    const originText =
      cacheStatus === 'HIT'
        ? 'Entregado al instante desde la caché del servidor.'
        : 'Procesado correctamente. Tu descarga ha comenzado.';

    showSuccess(`${originText} (${filename})`);
  } catch (err) {
    showError(err.message || 'No se pudo conectar con el servidor.');
  } finally {
    setLoading(false);
  }
});