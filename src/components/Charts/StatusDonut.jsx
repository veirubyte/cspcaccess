import React, { useMemo } from 'react';
import { ArcElement, Chart as ChartJS, Tooltip } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';

ChartJS.register(ArcElement, Tooltip);

const STATUS_META = [
  { key: 'available', label: 'Available', color: '#0f8a4b' },
  { key: 'occupied', label: 'Occupied', color: '#2f6fed' },
  { key: 'pending', label: 'Pending / Reported', color: '#b4720a' },
  { key: 'maintenance', label: 'Under maintenance', color: '#d95c0b' },
  { key: 'out_of_order', label: 'Out of Order', color: '#c62a3f' },
  { key: 'unavailable', label: 'Unavailable', color: '#8b97ab' },
];

export default function StatusDonut({ counts }) {
  const safeCounts = counts || {
    available: 0,
    occupied: 0,
    pending: 0,
    maintenance: 0,
    out_of_order: 0,
    unavailable: 0,
  };

  const chartData = useMemo(
    () => ({
      labels: STATUS_META.map((s) => s.label),
      datasets: [
        {
          data: STATUS_META.map((s) => safeCounts[s.key] || 0),
          backgroundColor: STATUS_META.map((s) => s.color),
          borderWidth: 0,
          hoverOffset: 4,
        },
      ],
    }),
    [
      safeCounts.available,
      safeCounts.occupied,
      safeCounts.pending,
      safeCounts.maintenance,
      safeCounts.out_of_order,
      safeCounts.unavailable,
    ]
  );

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: {
        legend: { display: false },
      },
    }),
    []
  );

  return (
    <>
      <div className="chart-box">
        <Doughnut data={chartData} options={options} />
      </div>
      <div className="legend-list">
        {STATUS_META.map((row) => (
          <div key={row.key} className="legend-row">
            <span className="legend-dot" style={{ background: row.color }} />
            <span className="name">{row.label}</span>
            <span className="val">{safeCounts[row.key] || 0}</span>
          </div>
        ))}
      </div>
    </>
  );
}
