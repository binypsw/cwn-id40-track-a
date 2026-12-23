'use client';

export default function DatePicker({ date }) {
  return (
    <label>วันที่ส่ง (เวลาไทย)
      <input type="date" defaultValue={date} data-testid="report-date"
        onChange={event => { if (event.target.value) window.location.assign(`/report?date=${event.target.value}`); }} />
    </label>
  );
}
