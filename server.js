const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'tasks.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function readTasks() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeTasks(tasks) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2));
}

app.get('/api/tasks', (req, res) => {
  res.json(readTasks());
});

app.post('/api/tasks', (req, res) => {
  const { id, title, priority, done, updatedAt } = req.body;
  if (!id || !title) return res.status(400).json({ error: 'Missing id or title' });

  const tasks = readTasks();
  const existing = tasks.find(t => t.id === id);
  
  if (existing) {
    return res.status(200).json(existing); 
  }

  const newTask = { id, title, priority: priority || 'normal', done: !!done, updatedAt: updatedAt || new Date().toISOString() };
  tasks.push(newTask);
  writeTasks(tasks);
  
  res.status(201).json(newTask);
});

app.patch('/api/tasks/:id', (req, res) => {
  const { id } = req.params;
  const tasks = readTasks();
  const index = tasks.findIndex(t => t.id === id);

  if (index === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const updatedTask = { ...tasks[index], ...req.body, id };
  tasks[index] = updatedTask;
  writeTasks(tasks);

  res.json(updatedTask);
});

app.delete('/api/tasks/:id', (req, res) => {
  const { id } = req.params;
  const tasks = readTasks();
  const filtered = tasks.filter(t => t.id !== id);

  if (tasks.length !== filtered.length) {
    writeTasks(filtered);
  }
  
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});