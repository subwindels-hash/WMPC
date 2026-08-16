'use client';
import { useEffect, useState } from 'react';

export default function BookingsPage() {
  const [upcoming, setUpcoming] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/appointments/my/upcoming`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setUpcoming(d.data ?? []));
  }, []);

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Appointment Bookings — calendar integration (Google/Outlook/Apple via Step 173)</h1>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Upcoming Appointments — reschedule/cancel/reminders via Notification Center (Step 152)</h3>
        <div className="mt-3 space-y-2">
          {upcoming.length === 0 ? <div className="text-sm text-gray-500">No upcoming appointments</div> : upcoming.map((a: any) => (
            <div key={a.id} className="flex justify-between items-center bg-gray-50 p-3 rounded text-sm">
              <div><div className="font-medium">{a.product?.name ?? `Product ${a.product_id}`}</div><div className="text-xs text-gray-500">{new Date(a.slot_start).toLocaleString()} - {new Date(a.slot_end).toLocaleString()} • {a.timezone} • {a.status}</div></div>
              <div className="text-xs">{a.meeting_url ? <a href={a.meeting_url} target="_blank" className="text-blue-600">Meeting Link</a> : 'No link'}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="bg-green-50 dark:bg-green-900/10 p-4 rounded text-xs">
        <div className="font-semibold">Booking Engine (deep) — availability {`{days:[1-5], slots:["09:00","11:00"], buffer_min:15}`}, max per slot, conflict detection `detectAppointmentConflict`, slot generation `generateSlotsForDay`, timezone Africa/Lagos (default). Reuses Step 174 Scheduling/Calendar platform for underlying calendar + Step 152 Notification Center for reminders.</div>
      </div>
    </div>
  );
}
