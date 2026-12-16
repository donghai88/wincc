'use client';

import TroughLocationManager from '@/components/TroughLocationManager';
import { useTroughLocations } from '@/hooks/useTroughLocations';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock3,
  MousePointer2,
  Move,
  RotateCcw,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import {
  DONGHUA_CAMERAS,
  TROUGH_MONITOR_POINTS,
  normalizeTroughLocationId,
  resolveTroughAlarmLocationId,
} from '@/data/trough-monitor-points';
import type { WinCCInstance } from '@/types/template';
import { useBusinessAlarmFeed } from '@/hooks/useBusinessAlarmFeed';
import { useModbusTemperatureFeed } from '@/hooks/useModbusTemperatureFeed';
import type { HotMetalTroughSimSceneProps } from './HotMetalTroughSimScene';
import workspaceStyles from '../MonitoringWorkspace.module.css';
import styles from './HotMetalTroughSimTwin.module.css';

export type SimulationLayer = 'cad' | 'temperature' | 'pressure' | 'erosion' | 'burden' | 'flow';

const HotMetalTroughSimScene = dynamic<HotMetalTroughSimSceneProps>(() => import('./HotMetalTroughSimScene'), {
  ssr: false,
  loading: () => (
    <div className={styles.sceneLoading} role="status" aria-live="polite">
      <div className={styles.loadingMark} />
      <span>正在加载视觉仿真场景</span>
    </div>
  ),
});

interface HotMetalTroughSimTwinProps {
  wincc: WinCCInstance;
  onBack: () => void;
}

interface LayerConfig {
  id: SimulationLayer;
  name: string;
  color: string;
  legendMin: string;
  legendMax: string;
}

const cadLayerConfig: LayerConfig = {
  id: 'cad',
  name: '模型本体',
  color: '#7dd3fc',
  legendMin: '原始几何',
  legendMax: '渲染增强',
};

const modbusFeedLabels = {
  mock: '模拟数据',
  connecting: '连接中',
  connected: '实时数据',
  fallback: '备用数据',
  error: '推送异常',
  retrying: '重连中',
} as const;

export default function HotMetalTroughSimTwin({ wincc, onBack }: HotMetalTroughSimTwinProps) {
  const [focus, setFocus] = useState<{slot: number; id?: string}>({slot: 0});
  const activeLayer: SimulationLayer = 'cad';
  const modbusFeed = useModbusTemperatureFeed();
  const businessAlarmFeed = useBusinessAlarmFeed();
  const modbusPoint = modbusFeed.point;
  const locations = useTroughLocations();
  const modbusPoints = useMemo(() => modbusFeed.points.map(point => ({
    ...point,
    locationName: locations.names[normalizeTroughLocationId(point.locationId)] ?? point.locationName,
  })), [locations.names, modbusFeed.points]);
  const businessAlarm = businessAlarmFeed.alarm;
  const isModbusDisconnected = modbusFeed.status === 'error';
  const isModbusRetrying = modbusFeed.status === 'retrying';
  const isModbusConnectionIssue = isModbusDisconnected || isModbusRetrying;
  const isBusinessAlarmActive = Boolean(businessAlarm) && !isModbusConnectionIssue;
  const feedStatusLabel = isModbusDisconnected
    ? '连接中断'
    : isModbusRetrying
      ? '重连中'
      : isBusinessAlarmActive
        ? '高温报警'
        : modbusFeedLabels[modbusFeed.status];
  const activeConfig = cadLayerConfig;

  const pointsById = useMemo(() => {
    const map = new Map<string, (typeof modbusPoints)[number]>();
    modbusPoints.forEach((point) => {
      const locationId = normalizeTroughLocationId(point.locationId);
      if (!locationId) return;
      map.set(locationId, point);
    });
    return map;
  }, [modbusPoints]);

  const latestLocationId = modbusPoint ? normalizeTroughLocationId(modbusPoint.locationId) : '';
  const alarmLocationId = isBusinessAlarmActive
    ? resolveTroughAlarmLocationId(businessAlarm?.locationName, modbusPoints)
    : '';

  const pointRows = useMemo(() => (
    TROUGH_MONITOR_POINTS.map((monitorPoint) => {
      const live = pointsById.get(monitorPoint.locationId);
      return {
        id: monitorPoint.locationId,
        slot: monitorPoint.slot,
        temperature: live?.temperature,
        receivedAt: live?.receivedAt,
        locationName: locations.names[monitorPoint.locationId],
        isLive: Boolean(live),
        isLatest: latestLocationId === monitorPoint.locationId,
        isAlarm: alarmLocationId === monitorPoint.locationId,
      };
    })
  ), [alarmLocationId, latestLocationId, pointsById, locations.names]);

  const liveCount = pointRows.filter((row) => row.isLive).length;

  const statusRows = [
    { label: '连接状态', value: feedStatusLabel },
    { label: '已更新', value: `${liveCount} / ${TROUGH_MONITOR_POINTS.length}` },
    { label: '最后推送', value: modbusPoint?.receivedAt ?? '--' },
  ];

  const accentStyle = {
    '--active-color': activeConfig.color,
  } as CSSProperties;

  return (
    <section className={styles.simShell} aria-label={`${wincc.name}视觉仿真数字孪生`}>
      <header className={`${styles.topBar} ${workspaceStyles.topBar}`}>
        <div className={workspaceStyles.topBarInner}>
          <button className={styles.backButton} type="button" onClick={onBack} aria-label="返回设备类型总览">
            <ArrowLeft size={18} aria-hidden="true" />
            <span>返回</span>
          </button>

          <div className={styles.titleBlock}>
            <div className={styles.titleLine}>
              <h1>{wincc.name}</h1>
              <span className={styles.simBadge}>数字孪生版</span>
            </div>
            <p>{wincc.location} · 三维模型联动测点温度</p>
          </div>

          <div className={styles.statusCluster}>
            <span className={styles.statusPill}>{feedStatusLabel}</span>
            <span className={styles.clockPill}>
              <Clock3 size={14} aria-hidden="true" />
              {modbusPoint?.receivedAt ?? '等待实时数据'}
            </span>
          </div>
        </div>
      </header>

      <div className={`${styles.workspace} ${workspaceStyles.workspace}`} style={accentStyle}>
        <main className={styles.sceneDeck}>
          <HotMetalTroughSimScene
            activeLayer={activeLayer}
            rows={pointRows}
            focus={focus}
          />
          <div className={styles.viewBar}>
            <button type="button" aria-pressed={!focus.slot} onClick={() => setFocus({slot:0})}>全景</button>
            <select aria-label="摄像头视角" value={focus.slot} onChange={e=>setFocus({slot:Number(e.target.value)})}>
              <option value={0}>全部 11 路 · 37 个测点</option>
              {DONGHUA_CAMERAS.map(c => <option key={c.slot} value={c.slot}>
                {c.flow} · 通道 {String(c.slot).padStart(2,'0')} · {c.ip}
              </option>)}
            </select>
            <span>{focus.slot ? DONGHUA_CAMERAS[focus.slot-1].points.length+' 个测点' : '拖动查看背面与包底'}</span>
          </div>

          <div className={styles.sceneControls} aria-label="三维模型操作提示">
            <span>
              <MousePointer2 size={15} aria-hidden="true" />
              拖拽旋转
            </span>
            <span>
              <Move size={15} aria-hidden="true" />
              右键平移
            </span>
            <span>
              <RotateCcw size={15} aria-hidden="true" />
              滚轮缩放
            </span>
          </div>
        </main>

        <aside className={styles.inspector} aria-label="资源状态">
          <section className={styles.statusPanel}>
            <div className={styles.panelHeader}>
              <strong>资源状态</strong>
              <TroughLocationManager locations={locations} />
            </div>

            <div className={styles.statusStrip} aria-label="连接概览" data-status={isBusinessAlarmActive ? 'alarm' : modbusFeed.status}>
              {statusRows.map((row) => (
                <div className={styles.statusStripCell} key={row.label}>
                  <span>{row.label}</span>
                  <strong>{row.value}</strong>
                </div>
              ))}
            </div>

            {isBusinessAlarmActive && businessAlarm && (
              <div className={styles.alarmBanner} role="status">
                <div>
                  <span>高温报警</span>
                  <strong>{businessAlarm.locationName || '测点告警'}</strong>
                </div>
                <p>
                  峰值 {businessAlarm.maxTemp.toFixed(1)}°C · 阈值 {businessAlarm.thresholdTemp.toFixed(1)}°C · {businessAlarm.receivedAt}
                </p>
              </div>
            )}

            {(modbusFeed.message || (businessAlarmFeed.message && isBusinessAlarmActive)) && (
              <p className={styles.feedMessage}>
                {modbusFeed.message || businessAlarmFeed.message}
              </p>
            )}

            <div className={styles.pointSectionHeader}>
              <span>测点温度</span>
              <strong>有数 {liveCount} · 空位 {TROUGH_MONITOR_POINTS.length - liveCount}</strong>
            </div>

            <div className={styles.pointGrid} aria-label="37 个测点温度">
              {pointRows.map((row) => (
                <button
                  type="button"
                  aria-pressed={focus.id === row.id}
                  onClick={() => setFocus({slot:row.slot, id:row.id})}
                  key={row.id}
                  className={styles.pointCell}
                  data-live={row.isLive ? 'true' : 'false'}
                  data-latest={row.isLatest ? 'true' : 'false'}
                  data-alarm={row.isAlarm ? 'true' : 'false'}
                >
                  <span title={row.locationName}>{row.locationName}</span>
                  <strong>
                    {row.temperature !== undefined ? row.temperature.toFixed(1) : '--'}
                    <small>°C</small>
                  </strong>
                  <em>{row.id} · 通道 {String(row.slot).padStart(2,'0')}</em>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}
