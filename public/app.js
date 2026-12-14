import { getAllTasks, putTask, deleteTaskLocal, enqueueOp, getOutbox } from './db.js';
import { syncOutbox } from './sync.js';

const taskList = document.getElementById('taskList');
const taskForm = document.getElementById('taskForm');
const taskTitle = document.getElementById('taskTitle');
const taskPriority = document.getElementById('taskPriority');
const queueCount = document.getElementById('queueCount');
const queueDisplay = document.getElementById('queueDisplay');
const netStatus = document.getElementById('netStatus');
const syncLog = document.getElementById('syncLog');
const taskTotal = document.getElementById('taskTotal');

function addLog(msg, type = '') {
    const time = new Date().toLocaleTimeString();
    const div = document.createElement('div');
    div.className = `log-line ${type}`;
    div.textContent = `> [${time}] ${msg.toUpperCase()}`;
    syncLog.appendChild(div);
    syncLog.scrollTop = syncLog.scrollHeight;
}

function updateNetworkStatus() {
    if (navigator.onLine) {
        netStatus.textContent = 'STATUS: ONLINE';
        netStatus.className = 'brutal-box status-online';
    } else {
        netStatus.textContent = 'STATUS: OFFLINE';
        netStatus.className = 'brutal-box status-offline';
    }
}

async function updateQueueCount() {
    const queue = await getOutbox();
    queueCount.textContent = queue.length;
    queueDisplay.style.display = queue.length > 0 ? 'block' : 'none';
}

function renderTasks(tasks) {
    taskTotal.textContent = tasks.length;

    if (tasks.length === 0) {
        taskList.innerHTML = '<div class="empty-msg">NO TASKS FOUND...</div>';
        return;
    }

    const sorted = [...tasks].sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (a.priority === 'high' && b.priority !== 'high') return -1;
        if (b.priority === 'high' && a.priority !== 'high') return 1;
        return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

    taskList.innerHTML = sorted.map(t => {
        const isPending = t.syncStatus === 'pending';
        const badgeClass = isPending ? 'badge-pending' : 'badge-synced';
        const badgeText = isPending ? 'PENDING' : 'SYNCED';

        return `
      <div class="task-item ${t.priority === 'high' ? 'priority-high' : ''}">
        <div class="task-content">
          <input type="checkbox" class="task-checkbox" ${t.done ? 'checked' : ''} data-id="${t.id}" data-action="toggle">
          <span class="task-title ${t.done ? 'done' : ''}">${t.title}</span>
        </div>
        <div class="task-actions">
          <span class="badge ${badgeClass}">${badgeText}</span>
          <button class="btn-delete" data-id="${t.id}" data-action="delete" title="Удалить">X</button>
        </div>
      </div>
    `;
    }).join('');
}

async function loadTasks() {
    const tasks = await getAllTasks();
    renderTasks(tasks);
}

async function triggerSync() {
    if (!navigator.onLine) return;
    await syncOutbox(() => updateQueueCount(), (msg) => addLog(msg, 'success'));
    await updateQueueCount();
    await loadTasks();
}

taskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = taskTitle.value.trim();
    if (!title) return;

    const task = {
        id: crypto.randomUUID(),
        title,
        priority: taskPriority.value,
        done: false,
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending'
    };

    await putTask(task);
    await enqueueOp({ type: 'CREATE', taskId: task.id, payload: task, createdAt: Date.now() });

    taskTitle.value = '';
    addLog(navigator.onLine ? `Задача создана: "${title}"` : `Офлайн: "${title}" в очереди`);

    await loadTasks();
    await updateQueueCount();
    await triggerSync();
});

taskList.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;

    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const tasks = await getAllTasks();
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    if (action === 'toggle') {
        task.done = !task.done;
        task.updatedAt = new Date().toISOString();
        task.syncStatus = 'pending';
        await putTask(task);
        await enqueueOp({ type: 'UPDATE', taskId: task.id, payload: task, createdAt: Date.now() });
        addLog(`Обновлен статус: "${task.title}"`);
    } else if (action === 'delete') {
        await deleteTaskLocal(id);
        await enqueueOp({ type: 'DELETE', taskId: id, payload: null, createdAt: Date.now() });
        addLog(`Удалена задача: "${task.title}"`);
    }

    await loadTasks();
    await updateQueueCount();
    await triggerSync();
});

document.getElementById('syncBtn').addEventListener('click', () => {
    addLog('Запущена ручная синхронизация');
    triggerSync();
});

document.getElementById('clearLogBtn').addEventListener('click', () => {
    syncLog.innerHTML = '<div class="log-line">> LOG CLEARED.</div>';
});

window.addEventListener('online', () => {
    updateNetworkStatus();
    addLog('Соединение восстановлено', 'success');
    triggerSync();
});

window.addEventListener('offline', () => {
    updateNetworkStatus();
    addLog('Нет сети. Переход в офлайн', 'error');
});

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(console.error);
}

updateNetworkStatus();
loadTasks();
updateQueueCount();