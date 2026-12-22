const QUEUE_KEY = 'spkrt1613_offline_queue';

export function getOfflineQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function setOfflineQueue(arr) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage quota errors
  }
}

export function getQueueCount() {
  return getOfflineQueue().length;
}

export function enqueueOffline(type, args, label) {
  const queue = getOfflineQueue();
  queue.push({
    id: `Q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type, // 'saveKunjungan' | 'saveProfil' | 'saveKomoditasBatch'
    args,
    label: label || type,
    createdAt: new Date().toISOString()
  });
  setOfflineQueue(queue);
  return queue.length;
}

export function isNetworkError(err) {
  if (!navigator.onLine) return true;
  const msg = String((err && err.message) || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed')
  );
}

export async function flushOfflineQueue(api) {
  const queue = getOfflineQueue();
  if (!queue.length) return { sent: 0, remaining: 0 };

  const remaining = [];
  let sent = 0;

  for (const item of queue) {
    try {
      if (item.type === 'saveKunjungan') {
        await api.saveKunjungan(item.args.payload);
      } else if (item.type === 'saveProfil') {
        await api.saveProfil(item.args.payload);
      } else if (item.type === 'saveKomoditasBatch') {
        await api.saveKomoditasBatch(item.args.items, item.args.meta);
      }
      sent += 1;
    } catch (err) {
      if (isNetworkError(err)) {
        remaining.push(item);
      }
      // non-network errors are dropped to avoid infinite retry loops
    }
  }

  setOfflineQueue(remaining);
  return { sent, remaining: remaining.length };
}
