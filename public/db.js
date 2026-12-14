const DB_NAME = 'offline-tracker-db';
const DB_VERSION = 1;

export function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('tasks')) {
        db.createObjectStore('tasks', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'opId', autoIncrement: true });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function runStore(storeName, mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = action(store);

    let result;
    req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || req.error);
  });
}

export async function getAllTasks() {
  return runStore('tasks', 'readonly', (store) => store.getAll());
}

export async function putTask(task) {
  return runStore('tasks', 'readwrite', (store) => store.put(task));
}

export async function deleteTaskLocal(id) {
  return runStore('tasks', 'readwrite', (store) => store.delete(id));
}

export async function getOutbox() {
  return runStore('outbox', 'readonly', (store) => store.getAll());
}

export async function enqueueOp(op) {
  return runStore('outbox', 'readwrite', (store) => store.add(op));
}

export async function removeOp(opId) {
  return runStore('outbox', 'readwrite', (store) => store.delete(opId));
}