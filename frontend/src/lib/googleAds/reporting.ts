export type GoogleAdsDay = {
  date: string; impressions: number; clicks: number; cost: number;
  conversions: number; conversionValue: number;
};

export function aggregateGoogleAdsDays(days: GoogleAdsDay[], period: 'daily' | 'weekly' | 'monthly'): GoogleAdsDay[] {
  if (period === 'daily') return days;
  const groups = new Map<string, GoogleAdsDay>();
  for (const day of days) {
    const date = new Date(`${day.date}T00:00:00.000Z`);
    let key = day.date.slice(0, 7);
    if (period === 'weekly') {
      const weekday = date.getUTCDay() || 7;
      date.setUTCDate(date.getUTCDate() - weekday + 1);
      key = date.toISOString().slice(0, 10);
    }
    const group = groups.get(key) || { date: key, impressions: 0, clicks: 0, cost: 0, conversions: 0, conversionValue: 0 };
    for (const field of ['impressions', 'clicks', 'cost', 'conversions', 'conversionValue'] as const) group[field] += day[field];
    groups.set(key, group);
  }
  return [...groups.values()];
}
