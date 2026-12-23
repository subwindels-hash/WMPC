const KEY = 'wmpc_recent_vehicles';

export function recentIds(): number[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((n) => Number.isInteger(n)).slice(0, 8) : [];
  } catch { return []; }
}

export function rememberVehicle(id: number) {
  try { localStorage.setItem(KEY, JSON.stringify([id, ...recentIds().filter((n) => n !== id)].slice(0, 8))); } catch { /* storage unavailable */ }
}
