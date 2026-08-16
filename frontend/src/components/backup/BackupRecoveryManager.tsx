'use client';
import { useEffect, useState } from 'react';

export default function BackupRecoveryManager() {
  const [backups, setBackups] = useState<any[]>([]);
  const [ha, setHa] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/backup/records`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setBackups(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/backup/ha-status`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setHa(d.data ?? [])).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4"><h4 className="font-semibold">Backup Records — {backups.length}</h4><div className="mt-2 space-y-1">{backups.map((b: any) => <div key={b.id} className="text-xs p-2 bg-gray-50 rounded">{b.type} {b.entity_type} @ {b.location} • {b.status} • RPO {b.rpo_target} RTO {b.rto_target} • {b.encryption}</div>)}{backups.length === 0 && <div className="text-xs text-gray-500">BackupRecord type full/incremental/snapshot/entity_type database/files/warehouse/config/location/size/encryption AES-256-GCM/checksum/status SUCCESS/FAILED/VERIFYING/verified_at/expires_at/rpo_target/rto_target + RestoreTest + DrDrill + FailoverEvent + DR Plan + HA Status. Pure calculateRpoRto lastBackup → rpo + rtoEstimate 1.5x+10, verifyBackup checksum, planDrDrill daysSince + interval.</div>}</div></div>
        <div className="border rounded p-4"><h4 className="font-semibold">HA Status — {ha.length}</h4><div className="mt-2 space-y-1">{ha.map((h: any) => <div key={`${h.service_name}-${h.region}`} className="text-xs p-2 bg-blue-50 rounded flex justify-between"><span>{h.service_name} @ {h.region} — {h.status}</span><span className="text-gray-500">lat {h.latency_ms}ms uptime {h.uptime_pct}%</span></div>)}{ha.length === 0 && <div className="text-xs text-gray-500">HaStatus service/region/status HEALTHY/DEGRADED/DOWN/latency/uptime_pct/last_check. Pure haStatus latencies → status HEALTHY/DEGRADED/DOWN + avg/uptime. FailoverEvent from_region/to_region/reason/status INITIATED/IN_PROGRESS/COMPLETED/FAILED.</div>}</div></div>
      </div>
      <div className="border rounded p-4 bg-green-50 dark:bg-green-900/10"><h4 className="font-semibold text-sm">RPO/RTO + DR Plans + Incident Playbooks</h4><div className="text-xs text-gray-600 mt-1">DisasterRecoveryPlan name/description/rpo_minutes/rto_minutes/steps JSON order/action/responsible/timeout/is_active/last_tested_at. RPO/RTO targets visualization, failover/failback, DR drills, HA, multi-region recovery, incident playbooks. Reuses OperationalAlert/SecretEntry for backup encryption keys.</div></div>
    </div>
  );
}
