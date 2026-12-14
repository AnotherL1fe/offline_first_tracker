import { getOutbox, removeOp, putTask, getAllTasks } from './db.js';

let isSyncing = false;

async function sendOperationToServer(op) {
  const url = `/api/tasks${op.type === 'CREATE' ? '' : '/' + op.taskId}`;
  
  const options = {
    method: op.type === 'CREATE' ? 'POST' : op.type === 'UPDATE' ? 'PATCH' : 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: op.type === 'DELETE' ? null : JSON.stringify(op.payload)
  };

  try {
    const res = await fetch(url, options);
    if (res.ok || res.status === 404 || res.status === 204) {
      return true; 
    }
    return false;
  } catch (err) {
    return false; 
  }
}

async function markTaskSynced(taskId) {
  const tasks = await getAllTasks();
  const task = tasks.find(t => t.id === taskId);
  if (task) {
    task.syncStatus = 'synced';
    await putTask(task);
  }
}

export async function syncOutbox(onProgress, onLog) {
  if (isSyncing || !navigator.onLine) return { skipped: true };
  isSyncing = true;

  try {
    const queue = await getOutbox();
    if (queue.length === 0) return { ok: true, count: 0 };

    let sent = 0;
    for (const op of queue) {
      const ok = await sendOperationToServer(op);
      if (!ok) {
        if (onLog) onLog(`Ошибка сети при отправке ${op.type}. Ждём...`);
        break; 
      }
      await removeOp(op.opId);
      
      if (op.type === 'CREATE' || op.type === 'UPDATE') {
        await markTaskSynced(op.taskId);
      }
      
      sent++;
      if (onProgress) onProgress();
    }

    if (onLog && sent > 0) onLog(`Успешно отправлено операций: ${sent}`);
    return { ok: true, count: sent };
  } finally {
    isSyncing = false;
  }
}