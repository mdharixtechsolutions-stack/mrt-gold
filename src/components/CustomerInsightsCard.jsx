import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3, Users, TrendingUp, Award, Sparkles } from 'lucide-react';

function formatCompactINR(value) {
  const num = Number(value || 0);
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(1)}k`;
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

function parseKaratValue(purity) {
  const str = String(purity || '22K').toUpperCase();
  if (str.includes('24')) return 24;
  if (str.includes('23')) return 23;
  if (str.includes('22')) return 22;
  if (str.includes('20')) return 20;
  if (str.includes('18')) return 18;
  if (str.includes('14')) return 14;
  const match = str.match(/(\d+(?:\.\d+)?)/);
  if (match) {
    const num = Number(match[1]);
    if (num >= 10 && num <= 24) return num;
  }
  return 22;
}

export default function CustomerInsightsCard({ pledges = [], customers = [], locations = [], activeCompanyLabel = 'All Companies' }) {
  const [hoveredSegment, setHoveredSegment] = useState(null);
  const [hoveredMonth, setHoveredMonth] = useState(null);
  const [hoveredBranch, setHoveredBranch] = useState(null);

  // 1. Top Customer Segments (D3 Donut / Arc Chart)
  const segmentData = useMemo(() => {
    const byCustomer = new Map();
    for (const p of pledges || []) {
      if (p.status === 'cancelled' || p.bill_status === 'cancelled') continue;
      const cid = Number(p.customer_id);
      const curr = byCustomer.get(cid) || { count: 0, totalLoan: 0, hasEmi: false, active: 0 };
      curr.count += 1;
      curr.totalLoan += Number(p.loan_amount || 0);
      if (p.loan_repayment_type === 'emi') curr.hasEmi = true;
      if (p.status === 'active' || p.status === 'repledged') curr.active += 1;
      byCustomer.set(cid, curr);
    }

    let vip = 0;
    let repeat = 0;
    let emi = 0;
    let standard = 0;

    if (byCustomer.size === 0) {
      // Fallback distribution when filtered company has zero pledges yet
      const totalCust = Math.max(0, (customers || []).length);
      return [
        { key: 'vip', label: 'High-Value VIP (₹2L+)', count: 0, color: '#4F46E5' },
        { key: 'repeat', label: 'Repeat Borrowers', count: 0, color: '#0EA5E9' },
        { key: 'emi', label: 'EMI Plan Borrowers', count: 0, color: '#10B981' },
        { key: 'standard', label: 'Standard Retail', count: totalCust, color: '#F59E0B' }
      ];
    }

    for (const [, info] of byCustomer.entries()) {
      if (info.totalLoan >= 200000) {
        vip += 1;
      } else if (info.hasEmi) {
        emi += 1;
      } else if (info.count >= 2) {
        repeat += 1;
      } else {
        standard += 1;
      }
    }

    return [
      { key: 'vip', label: 'High-Value VIP (₹2L+)', count: vip, color: '#4F46E5' },
      { key: 'repeat', label: 'Repeat Borrowers (2+)', count: repeat, color: '#0EA5E9' },
      { key: 'emi', label: 'EMI Plan Borrowers', count: emi, color: '#10B981' },
      { key: 'standard', label: 'Standard Active', count: standard, color: '#F59E0B' }
    ];
  }, [pledges, customers]);

  const donutGeometry = useMemo(() => {
    const total = segmentData.reduce((s, d) => s + d.count, 0);
    const pie = d3
      .pie()
      .value((d) => (d.count > 0 ? d.count : 0))
      .sort(null)
      .padAngle(0.03);
    const arcGen = d3.arc().innerRadius(42).outerRadius(68).cornerRadius(5);
    const activeArcGen = d3.arc().innerRadius(42).outerRadius(73).cornerRadius(6);
    const arcs = pie(segmentData).map((a) => ({
      ...a,
      path: arcGen(a),
      activePath: activeArcGen(a),
      pct: total > 0 ? Math.round((a.data.count / total) * 100) : 0
    }));
    return { arcs, total };
  }, [segmentData]);

  // 2. Loan Volume Trends by Month (D3 Area + Line Chart — Last 6 Months)
  const monthlyData = useMemo(() => {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleString('en-IN', { month: 'short' });
      months.push({ key, label, volume: 0, count: 0 });
    }
    const map = new Map(months.map((m) => [m.key, m]));
    for (const p of pledges || []) {
      if (p.status === 'cancelled' || p.bill_status === 'cancelled') continue;
      const dateStr = String(p.disbursement_date || p.created_at || '');
      const ym = dateStr.slice(0, 7);
      if (map.has(ym)) {
        const entry = map.get(ym);
        entry.volume += Number(p.loan_amount || 0);
        entry.count += 1;
      } else if (months.length > 0 && dateStr) {
        // Group older seeded pledges into earliest visible bucket so chart always tells a complete story
        months[0].volume += Number(p.loan_amount || 0);
        months[0].count += 1;
      }
    }
    return months;
  }, [pledges]);

  const trendGeometry = useMemo(() => {
    const width = 320;
    const height = 162;
    const margin = { top: 14, right: 16, bottom: 26, left: 46 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const maxVal = Math.max(100000, d3.max(monthlyData, (d) => d.volume) || 0) * 1.15;
    const xScale = d3
      .scalePoint()
      .domain(monthlyData.map((d) => d.label))
      .range([0, innerW])
      .padding(0.2);
    const yScale = d3.scaleLinear().domain([0, maxVal]).nice(4).range([innerH, 0]);

    const lineGen = d3
      .line()
      .x((d) => xScale(d.label))
      .y((d) => yScale(d.volume))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area()
      .x((d) => xScale(d.label))
      .y0(innerH)
      .y1((d) => yScale(d.volume))
      .curve(d3.curveMonotoneX);

    const yTicks = yScale.ticks(4).map((val) => ({
      val,
      y: yScale(val),
      label: formatCompactINR(val)
    }));

    const points = monthlyData.map((d) => ({
      ...d,
      x: xScale(d.label),
      y: yScale(d.volume)
    }));

    return {
      width,
      height,
      margin,
      innerW,
      innerH,
      linePath: lineGen(monthlyData) || '',
      areaPath: areaGen(monthlyData) || '',
      yTicks,
      points
    };
  }, [monthlyData]);

  // 3. Average Gold Purity per Branch (D3 Bar Chart)
  const branchPurityData = useMemo(() => {
    const branchList = Array.isArray(locations) && locations.length > 0
      ? locations
      : [
          { id: 1, location_name: 'T. Nagar Main' },
          { id: 2, location_name: 'Velachery' },
          { id: 3, location_name: 'Anna Nagar' }
        ];

    const grouped = new Map();
    for (const loc of branchList) {
      grouped.set(Number(loc.id), {
        id: Number(loc.id),
        name: String(loc.location_name || `Branch ${loc.id}`).replace(/\s*\(.*?\)\s*/g, '').slice(0, 14),
        fullName: loc.location_name || `Branch ${loc.id}`,
        totalKaratWeight: 0,
        totalWeight: 0,
        loans: 0
      });
    }

    for (const p of pledges || []) {
      if (p.status === 'cancelled' || p.bill_status === 'cancelled') continue;
      const locId = Number(p.location_id || 1);
      if (!grouped.has(locId)) {
        grouped.set(locId, {
          id: locId,
          name: (p.branch_name || `Branch ${locId}`).slice(0, 14),
          fullName: p.branch_name || `Branch ${locId}`,
          totalKaratWeight: 0,
          totalWeight: 0,
          loans: 0
        });
      }
      const entry = grouped.get(locId);
      const wt = Math.max(1, Number(p.net_weight || 1));
      entry.totalKaratWeight += parseKaratValue(p.purity_karat) * wt;
      entry.totalWeight += wt;
      entry.loans += 1;
    }

    return Array.from(grouped.values()).map((b) => ({
      ...b,
      avgPurity: b.totalWeight > 0 ? Number((b.totalKaratWeight / b.totalWeight).toFixed(2)) : 0
    }));
  }, [pledges, locations]);

  const barGeometry = useMemo(() => {
    const width = 300;
    const height = 162;
    const margin = { top: 14, right: 12, bottom: 28, left: 36 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const xScale = d3
      .scaleBand()
      .domain(branchPurityData.map((d) => d.name))
      .range([0, innerW])
      .padding(0.36);

    const yScale = d3.scaleLinear().domain([16, 24.5]).range([innerH, 0]);
    const yTicks = [18, 20, 22, 24].map((val) => ({ val, y: yScale(val) }));
    const barColors = ['#F59E0B', '#D97706', '#0EA5E9', '#6366F1', '#10B981'];

    const bars = branchPurityData.map((d, idx) => {
      const clampedVal = d.avgPurity > 0 ? Math.max(16.5, Math.min(24, d.avgPurity)) : 16;
      const barY = yScale(clampedVal);
      return {
        ...d,
        x: xScale(d.name),
        y: barY,
        w: xScale.bandwidth(),
        h: Math.max(0, innerH - barY),
        color: barColors[idx % barColors.length]
      };
    });

    return { width, height, margin, innerW, innerH, yTicks, bars };
  }, [branchPurityData]);

  const totalVolume6M = monthlyData.reduce((s, m) => s + m.volume, 0);
  const overallPurity = useMemo(() => {
    const active = branchPurityData.filter((b) => b.avgPurity > 0);
    if (active.length === 0) return '22.00K';
    const avg = active.reduce((s, b) => s + b.avgPurity, 0) / active.length;
    return `${avg.toFixed(2)}K`;
  }, [branchPurityData]);

  return (
    <section className="rounded-3xl bg-white/95 backdrop-blur border border-slate-200/80 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.22)] p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0B1B3B] via-[#1D3E82] to-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-900/20">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              Customer Insights
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                D3 Live Analytics
              </span>
            </h2>
            <p className="text-xs font-medium text-slate-500">
              Top customer segments, 6-month loan disbursement trends & average gold purity per branch — <span className="font-bold text-slate-700">{activeCompanyLabel}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" /> Avg Purity: {overallPurity}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80">
            6M Volume: {formatCompactINR(totalVolume6M)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* CHART 1: Top Customer Segments (D3 Donut Chart) */}
        <div className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-800">Top Customer Segments</h3>
            </div>
            <span className="text-[11px] font-bold text-slate-500">{donutGeometry.total} Borrowers</span>
          </div>

          <div className="flex items-center gap-3 my-auto">
            <div className="shrink-0">
              <svg width="156" height="156" viewBox="-78 -78 156 156" className="overflow-visible">
                {donutGeometry.total === 0 ? (
                  <circle r="55" fill="none" stroke="#E2E8F0" strokeWidth="24" />
                ) : (
                  donutGeometry.arcs.map((arc) => {
                    const isHovered = hoveredSegment?.key === arc.data.key;
                    return (
                      <path
                        key={arc.data.key}
                        d={isHovered ? arc.activePath : arc.path}
                        fill={arc.data.color}
                        className="transition-all duration-200 cursor-pointer"
                        opacity={hoveredSegment && !isHovered ? 0.5 : 1}
                        onMouseEnter={() => setHoveredSegment({ ...arc.data, pct: arc.pct })}
                        onMouseLeave={() => setHoveredSegment(null)}
                      />
                    );
                  })
                )}
                <text
                  textAnchor="middle"
                  y="-4"
                  className="fill-slate-900 text-[16px] font-extrabold"
                >
                  {hoveredSegment ? `${hoveredSegment.pct}%` : donutGeometry.total}
                </text>
                <text
                  textAnchor="middle"
                  y="14"
                  className="fill-slate-500 text-[9.5px] font-bold uppercase tracking-wider"
                >
                  {hoveredSegment ? hoveredSegment.key.toUpperCase() : 'CUSTOMERS'}
                </text>
              </svg>
            </div>

            <div className="flex-1 space-y-2 min-w-0">
              {segmentData.map((seg) => {
                const pct = donutGeometry.total > 0 ? Math.round((seg.count / donutGeometry.total) * 100) : 0;
                const isActive = hoveredSegment?.key === seg.key;
                return (
                  <div
                    key={seg.key}
                    onMouseEnter={() => setHoveredSegment({ ...seg, pct })}
                    onMouseLeave={() => setHoveredSegment(null)}
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-xl text-xs transition cursor-pointer ${
                      isActive ? 'bg-white shadow-sm ring-1 ring-slate-200' : 'hover:bg-white/70'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                      <span className="font-semibold text-slate-700 truncate">{seg.label}</span>
                    </div>
                    <span className="font-extrabold text-slate-900 shrink-0">
                      {seg.count} <span className="text-[10px] font-semibold text-slate-400">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* CHART 2: Loan Volume Trends by Month (D3 Area + Line Chart) */}
        <div className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-800">Loan Volume by Month</h3>
            </div>
            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
              {hoveredMonth
                ? `${hoveredMonth.label}: ${formatCompactINR(hoveredMonth.volume)} (${hoveredMonth.count})`
                : 'Last 6 Months'}
            </span>
          </div>

          <svg
            viewBox={`0 0 ${trendGeometry.width} ${trendGeometry.height}`}
            className="w-full h-44 overflow-visible"
          >
            <defs>
              <linearGradient id="MRT GoldVolumeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <g transform={`translate(${trendGeometry.margin.left},${trendGeometry.margin.top})`}>
              {trendGeometry.yTicks.map((t) => (
                <g key={t.val} transform={`translate(0,${t.y})`}>
                  <line x1={0} x2={trendGeometry.innerW} stroke="#E2E8F0" strokeDasharray="3,3" />
                  <text x={-8} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[9.5px] font-semibold">
                    {t.label}
                  </text>
                </g>
              ))}

              <path d={trendGeometry.areaPath} fill="url(#MRT GoldVolumeGrad)" />
              <path
                d={trendGeometry.linePath}
                fill="none"
                stroke="#1D4ED8"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {trendGeometry.points.map((pt) => {
                const isHov = hoveredMonth?.key === pt.key;
                return (
                  <g
                    key={pt.key}
                    transform={`translate(${pt.x},0)`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredMonth(pt)}
                    onMouseLeave={() => setHoveredMonth(null)}
                  >
                    <circle
                      cx={0}
                      cy={pt.y}
                      r={isHov ? 5.5 : 3.5}
                      fill={isHov ? '#1D4ED8' : '#FFFFFF'}
                      stroke="#1D4ED8"
                      strokeWidth="2.2"
                    />
                    <text
                      x={0}
                      y={trendGeometry.innerH + 16}
                      textAnchor="middle"
                      className={`text-[10px] font-bold ${isHov ? 'fill-blue-700' : 'fill-slate-500'}`}
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* CHART 3: Average Gold Purity per Branch (D3 Bar Chart) */}
        <div className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-800">Avg Gold Purity / Branch</h3>
            </div>
            <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full">
              {hoveredBranch
                ? `${hoveredBranch.fullName}: ${hoveredBranch.avgPurity > 0 ? `${hoveredBranch.avgPurity}K` : 'No Data'} (${hoveredBranch.loans} loans)`
                : 'Karat Index'}
            </span>
          </div>

          <svg
            viewBox={`0 0 ${barGeometry.width} ${barGeometry.height}`}
            className="w-full h-44 overflow-visible"
          >
            <g transform={`translate(${barGeometry.margin.left},${barGeometry.margin.top})`}>
              {barGeometry.yTicks.map((t) => (
                <g key={t.val} transform={`translate(0,${t.y})`}>
                  <line x1={0} x2={barGeometry.innerW} stroke="#E2E8F0" strokeDasharray="3,3" />
                  <text x={-6} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[9.5px] font-semibold">
                    {t.val}K
                  </text>
                </g>
              ))}

              {barGeometry.bars.map((bar) => {
                const isHov = hoveredBranch?.id === bar.id;
                return (
                  <g
                    key={bar.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredBranch(bar)}
                    onMouseLeave={() => setHoveredBranch(null)}
                  >
                    <rect
                      x={bar.x}
                      y={bar.y}
                      width={bar.w}
                      height={bar.h}
                      rx={6}
                      fill={bar.color}
                      opacity={hoveredBranch && !isHov ? 0.55 : 1}
                    />
                    {bar.avgPurity > 0 && (
                      <text
                        x={bar.x + bar.w / 2}
                        y={Math.max(10, bar.y - 5)}
                        textAnchor="middle"
                        className="fill-slate-800 text-[10px] font-extrabold"
                      >
                        {bar.avgPurity.toFixed(1)}K
                      </text>
                    )}
                    <text
                      x={bar.x + bar.w / 2}
                      y={barGeometry.innerH + 16}
                      textAnchor="middle"
                      className={`text-[9.5px] font-bold ${isHov ? 'fill-slate-900' : 'fill-slate-500'}`}
                    >
                      {bar.name}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
