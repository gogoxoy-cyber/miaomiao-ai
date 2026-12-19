import React, { useEffect, useState } from 'react';
import { DailyLog } from '../types';

export const MiniSparkline: React.FC<{
  values: number[];
  color: string;
  fillColor: string;
}> = ({ values, color, fillColor }) => {
  const safe = values.length > 1 ? values : [40, 52, 46, 60, 55];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const range = Math.max(1, max - min);
  const w = 100;
  const h = 36;
  const pts = safe.map((v, i) => {
    const x = (i / (safe.length - 1)) * w;
    const y = h - 4 - ((v - min) / range) * (h - 10);
    return [x, y] as const;
  });
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `0,${h} ${line} ${w},${h}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-9 overflow-visible">
      <polygon points={area} fill={fillColor} />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pts.map(([x, y], idx) => (
        <circle key={idx} cx={x} cy={y} r="2" fill={color} />
      ))}
    </svg>
  );
};

export const DualTrendChart: React.FC<{ logs: DailyLog[] }> = ({ logs }) => {
  const data = logs.slice(-10);
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, data.length - 1));

  useEffect(() => {
    setSelectedIdx(Math.max(0, data.length - 1));
  }, [data.length]);

  if (data.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-[#9A8990] bg-[#FFF8F9] rounded-2xl">
        暂无实验记录，点上方「继续记录」开始生成趋势图~
      </div>
    );
  }

  const clampedIdx = Math.min(selectedIdx, data.length - 1);
  const w = 320;
  const h = 150;
  const padL = 26;
  const padR = 12;
  const padT = 16;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxLatency = Math.max(80, ...data.map((d) => d.sleepLatency));

  const points = data.map((d, i) => {
    const x = data.length === 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW;
    const y = padT + (1 - d.sleepLatency / maxLatency) * plotH;
    return { x, y, d, i };
  });

  const linePath = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const active = data[clampedIdx] || data[data.length - 1];

  return (
    <div>
      {active && (
        <div className="flex items-center justify-between text-[11px] bg-[#FFF6F8] rounded-xl px-3 py-1.5 mb-2 text-[#6F5C63]">
          <span>日期：{active.date}</span>
          <span>
            入睡 <strong className="text-[#F45D7D]">{active.sleepLatency} 分钟</strong> · 咖啡{' '}
            <strong className="text-[#8A6BE8]">{active.coffeeCups} 杯</strong>
          </span>
        </div>
      )}
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-40 select-none">
        {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
          const y = padT + t * plotH;
          const label = Math.round(maxLatency * (1 - t));
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="#F5E4E8"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9" fill="#B5A4AA">
                {label}
              </text>
            </g>
          );
        })}

        {points.map(({ x, d, i }) => {
          const barH = Math.min(plotH * 0.65, (d.coffeeCups / 4) * plotH * 0.65);
          const barY = padT + plotH - barH;
          return (
            <g key={d.id} onClick={() => setSelectedIdx(i)} className="cursor-pointer">
              <rect
                x={x - 5}
                y={barY}
                width={10}
                height={barH}
                rx={4}
                fill={clampedIdx === i ? '#9F86F7' : '#D9CCFF'}
              />
              {(i % 2 === 0 || i === points.length - 1) && (
                <text x={x} y={h - 6} textAnchor="middle" fontSize="9" fill="#A6959B">
                  {d.date}
                </text>
              )}
            </g>
          );
        })}

        {points.length > 1 && (
          <polyline
            points={linePath}
            fill="none"
            stroke="#FF7E97"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map(({ x, y, i, d }) => (
          <circle
            key={d.id}
            cx={x}
            cy={y}
            r={clampedIdx === i ? 4.5 : 3}
            fill={clampedIdx === i ? '#F45D7D' : '#FFFFFF'}
            stroke="#FF7E97"
            strokeWidth="2"
            className="cursor-pointer"
            onClick={() => setSelectedIdx(i)}
          />
        ))}
      </svg>
    </div>
  );
};

export const MiniBarRow: React.FC<{ values: number[]; labels: string[] }> = ({ values, labels }) => {
  const max = Math.max(3, ...values);
  return (
    <div className="flex items-end justify-between gap-2 h-16 pt-2">
      {values.map((v, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div className="w-full flex items-end justify-center h-10 bg-[#FFF3F5] rounded-lg p-0.5">
            <div
              className="w-full rounded-md transition-all"
              style={{
                height: `${Math.max(18, (v / max) * 100)}%`,
                background: v >= 2 ? 'linear-gradient(180deg,#FF7E97,#FFA3B5)' : '#FFD3DC',
              }}
            />
          </div>
          <span className="text-[9px] text-[#9A8990]">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
};
