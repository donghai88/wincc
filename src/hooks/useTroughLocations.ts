'use client';

import { useEffect, useState } from 'react';
import { buildApiUrl, isMockOnly } from '@/lib/api-config';
import { getTroughMonitorPoint, TROUGH_MONITOR_POINTS } from '@/data/trough-monitor-points';

type Names = Record<string, string>;
const defaults: Names = Object.fromEntries(TROUGH_MONITOR_POINTS.map(p => [p.locationId, p.locationName]));
const mockKey = 'donghua.mock.locations.v1';

async function request(change?: { id: string; name: string }) {
  const response = await fetch(buildApiUrl(change ? '/modbus/location' : '/modbus/location/list'), {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    ...(change && {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(change),
    }),
  });
  if (!response.ok) throw new Error('点位请求失败');
  const result = await response.json();
  if (result?.code != null && Number(result.code) !== 200) throw new Error('操作失败');
  return result?.data ?? result?.rows ?? result;
}

async function loadNames(): Promise<Names> {
  if (isMockOnly) return { ...defaults, ...JSON.parse(localStorage.getItem(mockKey) || '{}') };
  const rows = await request();
  if (!Array.isArray(rows)) throw new Error('点位列表格式异常');
  const names = { ...defaults };
  for (const row of rows) {
    const point = getTroughMonitorPoint(String(row?.id ?? ''));
    if (point && typeof row.name === 'string' && row.name.trim()) names[point.locationId] = row.name.trim();
  }
  return names;
}

export function useTroughLocations() {
  const [names, setNames] = useState(defaults);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = true;
    loadNames().then(data => {
      if (active) {
        setNames(data);
        setStatus('ready');
      }
    }).catch(() => {
      if (active) setStatus('error');
    });
    return () => { active = false; };
  }, [attempt]);

  async function save(id: string, name: string) {
    if (isMockOnly) {
      const current = JSON.parse(localStorage.getItem(mockKey) || '{}');
      localStorage.setItem(mockKey, JSON.stringify({ ...current, [id]: name }));
    } else if (Number(await request({ id, name })) !== 1) {
      throw new Error('未更新点位');
    }
    setNames(current => ({ ...current, [id]: name }));
  }

  return { names, status, save, reload: () => { setStatus('loading'); retry(n => n + 1); } };
}
