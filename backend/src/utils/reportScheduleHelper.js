const fs = require('fs');
const path = require('path');

const SCHEDULE_FILE = path.join(__dirname, '../../data/report_schedules.json');

function ensureScheduleFile() {
  const dir = path.dirname(SCHEDULE_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(SCHEDULE_FILE)) {
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify([]), 'utf8');
  }
}

function getSchedules() {
  ensureScheduleFile();
  try {
    const raw = fs.readFileSync(SCHEDULE_FILE, 'utf8');
    return JSON.parse(raw) || [];
  } catch  {
    return [];
  }
}

function saveSchedule(scheduleData) {
  const schedules = getSchedules();
  const newSchedule = {
    id: 'SCH_' + Date.now() + '_' + Math.round(Math.random() * 1000),
    phone: String(scheduleData.phone || '').trim(),
    category: scheduleData.category || 'ALL',
    dayOfMonth: Number(scheduleData.dayOfMonth || 1),
    timeOfDay: scheduleData.timeOfDay || '09:00',
    label: scheduleData.label || `${scheduleData.category || 'ALL'} Monthly Stock Report`,
    createdAt: new Date().toISOString(),
    lastSentAt: null
  };
  schedules.push(newSchedule);
  fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(schedules, null, 2), 'utf8');
  return newSchedule;
}

function deleteSchedule(id) {
  let schedules = getSchedules();
  schedules = schedules.filter(s => s.id !== id);
  fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(schedules, null, 2), 'utf8');
  return true;
}

function deleteAllSchedules() {
  ensureScheduleFile();
  fs.writeFileSync(SCHEDULE_FILE, JSON.stringify([], null, 2), 'utf8');
  return true;
}

function updateScheduleLastSent(id) {
  const schedules = getSchedules();
  const item = schedules.find(s => s.id === id);
  if (item) {
    item.lastSentAt = new Date().toISOString();
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(schedules, null, 2), 'utf8');
  }
}

module.exports = {
  getSchedules,
  saveSchedule,
  deleteSchedule,
  deleteAllSchedules,
  updateScheduleLastSent
};
