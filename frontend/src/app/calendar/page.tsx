'use client';
import CalendarPlatform from '@/components/schedulingCalendar/CalendarPlatform';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Scheduling & Calendar Platform — Step 173</h1>
      <p className="text-xs text-gray-500">Appointment scheduling, booking calendars, resource/staff scheduling, vendor availability, delivery scheduling, time-zone mgmt, recurring events, calendar sync, AI scheduling assistant, capacity planning. Pure hasConflict, findFirstFreeSlot, recurringOccurrences, capacityUtilization, timezoneConvert. Appointment Bookings (Step 129) reuse this engine — no second calendar.</p>
      <CalendarPlatform />
    </div>
  );
}
