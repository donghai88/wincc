'use client';

import { useRef, useState } from 'react';
import { Settings2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { TROUGH_MONITOR_POINTS } from '@/data/trough-monitor-points';
import type { useTroughLocations } from '@/hooks/useTroughLocations';
import { isMockOnly } from '@/lib/api-config';
import styles from './TroughLocationManager.module.css';

export default function TroughLocationManager({ locations, onSaved }: { locations: ReturnType<typeof useTroughLocations>; onSaved?: () => void }) {
  const { user } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  if (user?.role !== 'admin') return null;

  const changes = Object.keys(draft).filter(id => draft[id].trim() !== locations.names[id]);
  const invalid = changes.some(id => !draft[id].trim());

  async function submit() {
    setSaving(true);
    const results = await Promise.allSettled(changes.map(id => locations.save(id, draft[id].trim())));
    const errors = changes.filter((_, index) => results[index].status === 'rejected');
    if (errors.length < changes.length) onSaved?.();
    setFailed(errors);
    setSaving(false);
    if (!errors.length) dialog.current?.close();
  }

  return <>
    <button className={styles.trigger} disabled={locations.status === 'loading'} onClick={() => {
      if (locations.status === 'error') return locations.reload();
      setDraft(locations.names);
      setFailed([]);
      dialog.current?.showModal();
      dialog.current?.querySelector('section')?.scrollTo(0, 0);
    }}>
      <Settings2 size={14} />{locations.status === 'error' ? '名称加载失败 · 重试' : '点位管理'}
    </button>
    <dialog ref={dialog} className={styles.modal} aria-label="点位管理" onCancel={e => { if (saving) e.preventDefault(); }}>
      <header>
        <button aria-label="关闭" disabled={saving} onClick={() => dialog.current?.close()}><X size={18} /></button>
        <h2>点位管理</h2>
        数字孪生和监控中心共用点位名称。{isMockOnly && '模拟模式下仅保存在当前浏览器。'}
      </header>
      <section>
        <div className={styles.heading}><span>测点编号</span><span>默认位置</span><span>点位名称</span></div>
        {TROUGH_MONITOR_POINTS.map(({ locationId: id, locationName }) => {
          const number = id.slice(4).padStart(2, '0');
          const error = !draft[id]?.trim() ? '名称不能为空' : failed.includes(id) ? '保存失败，请重试' : '';
          return <label key={id}>
            <span>测点 {number}</span><span>{locationName}</span>
            <span>
              <input aria-label={locationName} aria-invalid={!!error} disabled={saving}
                value={draft[id] ?? ''} data-changed={changes.includes(id)}
                onChange={e => {
                  setDraft({ ...draft, [id]: e.target.value });
                  setFailed(failed.filter(key => key !== id));
                }} />
              {error && <small>{error}</small>}
            </span>
          </label>;
        })}
      </section>
      <footer>
        <span role="status">{failed.length ? `${failed.length} 个点位保存失败` : `已修改 ${changes.length} 个点位`}</span>
        <button disabled={saving} onClick={() => dialog.current?.close()}>取消</button>
        <button disabled={saving || invalid || !changes.length} onClick={submit}>{saving ? '保存中…' : '保存修改'}</button>
      </footer>
    </dialog>
  </>;
}
