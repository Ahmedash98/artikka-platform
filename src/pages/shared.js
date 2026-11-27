import { useState } from 'react';
import { useApp } from '../lib/store';
import { monthOf, monthsBetween, todayStr } from '../lib/util';

// الشهر المختار مشترك بين كل الصفحات (بيتحفظ لحد ما تقفل التاب)
let currentMonth = monthOf(todayStr());
export function useMonths() {
  const { settings } = useApp();
  const months = monthsBetween(settings?.start_date || todayStr(), todayStr());
  const [month, set] = useState(months.includes(currentMonth) ? currentMonth : months[0]);
  const setMonth = (m) => { currentMonth = m; set(m); };
  return { months, month, setMonth };
}
