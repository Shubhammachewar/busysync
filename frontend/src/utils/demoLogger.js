/**
 * Demo Session Activity Logger
 * Logs demo interactions and screen visits to the System Log Register
 */

let lastLoggedSignature = '';
let lastLoggedTime = 0;

export async function logDemoActivity(action, page, details = '', metadata = {}) {
  try {
    const isDemo = localStorage.getItem('busysync_demo_mode') === 'true' || 
                   sessionStorage.getItem('busysync_demo_mode') === 'true';
    if (!isDemo) return;

    // Deduplicate identical events within 1.5 seconds
    const sig = `${action}_${page}_${details}`;
    const now = Date.now();
    if (sig === lastLoggedSignature && (now - lastLoggedTime) < 1500) {
      return;
    }
    lastLoggedSignature = sig;
    lastLoggedTime = now;

    let username = 'demo';
    try {
      const uStr = localStorage.getItem('busysync_user');
      if (uStr) {
        const u = JSON.parse(uStr);
        if (u.username) username = u.username;
      }
    } catch (_) {}

    await fetch('/api/auth/demo-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        page: page || (typeof window !== 'undefined' ? window.location.pathname : '/'),
        details: details || '',
        metadata,
        username
      })
    });
  } catch (err) {
    // Non-blocking silent catch
  }
}

export async function fetchDemoLogs() {
  try {
    const res = await fetch('/api/auth/demo-logs');
    if (res.ok) {
      const data = await res.json();
      return data.logs || [];
    }
  } catch (err) {
    console.warn('Failed to fetch demo system logs:', err.message);
  }
  return [];
}

export async function clearDemoLogs() {
  try {
    const res = await fetch('/api/auth/demo-logs', { method: 'DELETE' });
    if (res.ok) {
      return true;
    }
  } catch (err) {
    console.warn('Failed to clear demo system logs:', err.message);
  }
  return false;
}
