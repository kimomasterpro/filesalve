/**
 * Crea una cola FIFO con límite de concurrencia.
 * @param {number} maxConcurrent
 */
function createConcurrencyQueue(maxConcurrent = 2) {
  let activeCount = 0;
  const pendingQueue = [];

  const next = () => {
    if (activeCount >= maxConcurrent || pendingQueue.length === 0) {
      return;
    }

    const { task, resolve, reject } = pendingQueue.shift();
    activeCount++;

    Promise.resolve()
      .then(task)
      .then(resolve)
      .catch(reject)
      .finally(() => {
        activeCount--;
        next();
      });
  };

  return {
    run(task) {
      return new Promise((resolve, reject) => {
        pendingQueue.push({ task, resolve, reject });
        next();
      });
    },
    getStats() {
      return {
        active: activeCount,
        pending: pendingQueue.length,
        maxConcurrent
      };
    }
  };
}

module.exports = { createConcurrencyQueue };