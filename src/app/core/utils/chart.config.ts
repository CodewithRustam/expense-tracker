import {
  ApexAxisChartSeries,
  ApexChart,
  ApexXAxis,
  ApexDataLabels,
  ApexTooltip,
  ApexFill,
  ApexPlotOptions,
  ApexYAxis,
  ApexGrid,
  ApexLegend,
  ApexStroke,
  ApexMarkers,
  ApexNonAxisChartSeries,
  ApexResponsive
} from "ng-apexcharts";
import { DashboardRange, DashboardTrendPoint } from "../models/Expense/DashboardAnalytics";

export type ChartOptions = {
  series: ApexAxisChartSeries;
  chart: ApexChart;
  xaxis: ApexXAxis;
  yaxis: ApexYAxis;
  dataLabels: ApexDataLabels;
  tooltip: ApexTooltip;
  fill: ApexFill;
  plotOptions: ApexPlotOptions;
  colors: string[];
  grid: ApexGrid;
  legend: ApexLegend;
  stroke: ApexStroke;
  markers: ApexMarkers;
};

export type DonutChartOptions = {
  series: ApexNonAxisChartSeries;
  chart: ApexChart;
  labels: string[];
  colors: string[];
  dataLabels: ApexDataLabels;
  plotOptions: ApexPlotOptions;
  responsive: ApexResponsive[];
  legend: ApexLegend;
  tooltip?: ApexTooltip;
  stroke?: ApexStroke;
};

export type HorizontalBarChartOptions = {
  series: ApexAxisChartSeries;
  chart: ApexChart;
  xaxis: ApexXAxis;
  yaxis: ApexYAxis;
  dataLabels: ApexDataLabels;
  plotOptions: ApexPlotOptions;
  colors: string[];
  grid: ApexGrid;
  legend: ApexLegend;
  tooltip: ApexTooltip;
  fill: ApexFill;
};

const formatCompactInr = (val: number): string => {
  if (val >= 100000) return '₹' + (val / 100000).toFixed(1) + 'L';
  if (val >= 1000) return '₹' + (val / 1000).toFixed(val % 1000 === 0 ? 0 : 1) + 'k';
  return '₹' + Math.round(val);
};

export const getBaseTrendChartOptions = (): ChartOptions => {
  return getDashboardTrendChartOptions({
    range: '6m',
    chartMode: 'area',
    isDark: false,
    height: 220,
    isCompact: true,
    points: []
  });
};

export interface DashboardTrendConfig {
  range: DashboardRange;
  chartMode: 'area' | 'bar';
  isDark: boolean;
  height: number;
  isCompact: boolean;
  points: DashboardTrendPoint[];
}

export const getDashboardTrendChartOptions = (cfg: DashboardTrendConfig): ChartOptions => {
  const { range, chartMode, isDark, height, isCompact, points } = cfg;
  const labelColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';
  const isBar = chartMode === 'bar';
  const isLongRange = range === '1y';

  const categories = points.map(p => p.label);
  const totalSeries = points.map(p => p.total);
  const yourPaidSeries = points.map(p => p.yourPaid);

  const series: ApexAxisChartSeries = [
    { name: 'Group Spend', data: totalSeries },
    { name: 'You Paid', data: yourPaidSeries }
  ];

  const colors = ['#6366f1', '#10b981'];

  return {
    series,
    chart: {
      type: isBar ? 'bar' : 'area',
      height,
      background: 'transparent',
      toolbar: { show: false },
      zoom: { enabled: false },
      animations: {
        enabled: true,
        speed: 550,
        animateGradually: { enabled: true, delay: 60 }
      },
      fontFamily: "'Poppins', sans-serif"
    },
    plotOptions: isBar
      ? {
          bar: {
            borderRadius: isLongRange ? 4 : 6,
            borderRadiusApplication: 'end',
            columnWidth: isLongRange ? (isCompact ? '64%' : '52%') : (isCompact ? '56%' : '46%')
          }
        }
      : {},
    dataLabels: {
      enabled: false
    },
    legend: {
      show: !isCompact,
      position: 'top',
      horizontalAlign: 'left',
      fontSize: '12px',
      fontWeight: 600,
      labels: { colors: isDark ? '#cbd5e1' : '#475569' },
      markers: { size: 6, shape: 'circle' } as any,
      itemMargin: { horizontal: 12, vertical: 0 }
    },
    stroke: isBar
      ? { show: true, width: 2, colors: ['transparent'] }
      : {
          curve: 'smooth',
          width: [3, 2.5],
          colors: ['#6366f1', '#10b981']
        },
    markers: isBar
      ? { size: 0 }
      : {
          size: isLongRange && isCompact ? 2.5 : (isCompact ? 3.5 : 4.5),
          colors: [isDark ? '#121622' : '#ffffff'],
          strokeColors: ['#6366f1', '#10b981'],
          strokeWidth: 2,
          hover: { size: 6 }
        },
    colors,
    fill: isBar
      ? {
          type: 'gradient',
          gradient: {
            shade: isDark ? 'dark' : 'light',
            type: 'vertical',
            shadeIntensity: 0.2,
            opacityFrom: 0.95,
            opacityTo: 0.72,
            stops: [0, 100]
          }
        }
      : {
          type: 'gradient',
          gradient: {
            shadeIntensity: 1,
            type: 'vertical',
            opacityFrom: 0.34,
            opacityTo: 0.02,
            stops: [0, 85, 100]
          }
        },
    xaxis: {
      categories,
      tickAmount: isLongRange && isCompact ? 6 : undefined,
      labels: {
        rotate: 0,
        hideOverlappingLabels: true,
        style: { colors: labelColor, fontSize: isCompact ? '10px' : '11px', fontWeight: 500 }
      },
      axisBorder: { show: false },
      axisTicks: { show: false },
      tooltip: { enabled: false }
    },
    yaxis: {
      show: true,
      tickAmount: isCompact ? 4 : 5,
      labels: {
        style: { colors: labelColor, fontSize: '10px', fontWeight: 500 },
        formatter: (val: number) => formatCompactInr(val)
      }
    },
    grid: {
      show: true,
      borderColor: gridColor,
      strokeDashArray: 4,
      yaxis: { lines: { show: true } },
      xaxis: { lines: { show: false } },
      padding: { left: 4, right: 8, top: 4, bottom: 0 }
    },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      shared: true,
      intersect: false,
      custom: ({ dataPointIndex }) => {
        const pt = points[dataPointIndex];
        if (!pt) return '';
        const bg = isDark ? '#0f172a' : '#ffffff';
        const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)';
        const titleColor = isDark ? '#f8fafc' : '#0f172a';
        const subColor = isDark ? '#94a3b8' : '#64748b';
        return `
          <div style="background:${bg};border:1px solid ${border};border-radius:10px;padding:10px 12px;font-family:'Poppins',sans-serif;min-width:155px;box-shadow:0 8px 24px rgba(0,0,0,0.18);">
            <div style="font-size:11px;font-weight:700;color:${titleColor};margin-bottom:6px;display:flex;justify-content:space-between;gap:12px;">
              <span>${pt.tooltipLabel || pt.label}</span>
              <span style="color:${subColor};font-weight:500;">${pt.expenseCount} txn${pt.expenseCount === 1 ? '' : 's'}</span>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;margin-bottom:3px;">
              <span style="color:${subColor};display:flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:#6366f1;display:inline-block;"></span>Group</span>
              <strong style="color:${titleColor};">₹${pt.total.toLocaleString('en-IN')}</strong>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;">
              <span style="color:${subColor};display:flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:#10b981;display:inline-block;"></span>You Paid</span>
              <strong style="color:#10b981;">₹${pt.yourPaid.toLocaleString('en-IN')}</strong>
            </div>
          </div>
        `;
      }
    }
  };
};

export const getDonutChartOptions = (isDark: boolean, height = 260): DonutChartOptions => {
  const textColor = isDark ? '#f2f2f7' : '#17172b';
  const strokeColor = isDark ? '#121622' : '#ffffff';

  return {
    series: [],
    colors: ['#6366f1', '#10b981', '#f59e0b', '#0ea5e9', '#ec4899', '#8b5cf6', '#64748b'],
    chart: {
      type: 'donut',
      height,
      background: 'transparent',
      animations: { enabled: true, speed: 450 },
      fontFamily: "'Poppins', sans-serif"
    },
    stroke: {
      show: true,
      width: 2,
      colors: [strokeColor]
    },
    labels: [],
    dataLabels: {
      enabled: true,
      formatter: (val: any) => (val >= 7 ? val.toFixed(0) + '%' : ''),
      style: { fontSize: '11px', fontFamily: 'Poppins, sans-serif', fontWeight: '600', colors: ['#fff'] },
      dropShadow: { enabled: false }
    },
    plotOptions: {
      pie: {
        donut: {
          size: '68%',
          labels: {
            show: true,
            name: { color: isDark ? '#94a3b8' : '#64748b', fontSize: '12px', fontWeight: 500 },
            value: {
              color: textColor,
              fontSize: '18px',
              fontWeight: 700,
              formatter: (val: string) => `₹${Number(val).toLocaleString('en-IN')}`
            },
            total: {
              show: true,
              label: 'Total',
              color: isDark ? '#94a3b8' : '#64748b',
              formatter: (w: any) => {
                const total = w.globals.seriesTotals.reduce((a: number, b: number) => a + b, 0);
                return `₹${Math.round(total).toLocaleString('en-IN')}`;
              }
            }
          }
        }
      }
    },
    legend: {
      show: true,
      position: 'bottom',
      labels: { colors: textColor },
      fontFamily: 'Poppins, sans-serif',
      fontSize: '12px',
      markers: { size: 6, shape: 'circle' } as any,
      itemMargin: { horizontal: 8, vertical: 4 }
    },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      y: { formatter: (val: number) => `₹${val.toLocaleString('en-IN')}` }
    },
    responsive: [{ breakpoint: 480, options: { chart: { height: 235 } } }]
  };
};

export const getDashboardMemberBarOptions = (
  isDark: boolean,
  categories: string[],
  paidData: number[],
  shareData: number[],
  height = 250
): HorizontalBarChartOptions => {
  const labelColor = isDark ? '#cbd5e1' : '#475569';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';

  return {
    series: [
      { name: 'Paid', data: paidData },
      { name: 'Fair Share', data: shareData }
    ],
    chart: {
      type: 'bar',
      height: Math.max(height, categories.length * 46),
      background: 'transparent',
      toolbar: { show: false },
      animations: { enabled: true, speed: 450 },
      fontFamily: "'Poppins', sans-serif"
    },
    plotOptions: {
      bar: {
        horizontal: true,
        borderRadius: 5,
        borderRadiusApplication: 'end',
        barHeight: '62%'
      }
    },
    colors: ['#6366f1', '#94a3b8'],
    dataLabels: { enabled: false },
    fill: { opacity: [0.95, 0.72] },
    xaxis: {
      categories,
      labels: {
        style: { colors: labelColor, fontSize: '10px' },
        formatter: (val: any) => formatCompactInr(Number(val))
      },
      axisBorder: { show: false },
      axisTicks: { show: false }
    },
    yaxis: {
      labels: {
        style: { colors: labelColor, fontSize: '12px', fontWeight: 600 },
        maxWidth: 110
      }
    },
    grid: {
      borderColor: gridColor,
      strokeDashArray: 4,
      xaxis: { lines: { show: true } },
      yaxis: { lines: { show: false } }
    },
    legend: {
      show: true,
      position: 'top',
      horizontalAlign: 'left',
      fontSize: '12px',
      fontWeight: 600,
      labels: { colors: labelColor },
      markers: { size: 6, shape: 'circle' } as any
    },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      shared: true,
      intersect: false,
      y: { formatter: (val: number) => `₹${val.toLocaleString('en-IN')}` }
    }
  };
};

export const getSingleSeriesBarOptions = (
  isDark: boolean,
  categories: string[],
  values: number[],
  seriesName = 'Amount',
  accentColor = '#6366f1',
  height = 240
): HorizontalBarChartOptions => {
  const labelColor = isDark ? '#cbd5e1' : '#475569';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';

  return {
    series: [{ name: seriesName, data: values }],
    chart: {
      type: 'bar',
      height: Math.max(height, categories.length * 42),
      background: 'transparent',
      toolbar: { show: false },
      animations: { enabled: true, speed: 450 },
      fontFamily: "'Poppins', sans-serif"
    },
    plotOptions: {
      bar: {
        horizontal: true,
        borderRadius: 6,
        borderRadiusApplication: 'end',
        barHeight: '58%',
        distributed: true
      }
    },
    colors: ['#6366f1', '#10b981', '#f59e0b', '#0ea5e9', '#ec4899', '#8b5cf6', accentColor],
    dataLabels: {
      enabled: true,
      formatter: (val: any) => '₹' + Number(val).toLocaleString('en-IN'),
      style: { fontSize: '11px', fontWeight: '600', colors: ['#ffffff'] }
    },
    fill: { opacity: 0.92 },
    xaxis: {
      categories,
      labels: {
        style: { colors: labelColor, fontSize: '10px' },
        formatter: (val: any) => formatCompactInr(Number(val))
      },
      axisBorder: { show: false },
      axisTicks: { show: false }
    },
    yaxis: {
      labels: {
        style: { colors: labelColor, fontSize: '12px', fontWeight: 600 },
        maxWidth: 120
      }
    },
    grid: {
      borderColor: gridColor,
      strokeDashArray: 4,
      xaxis: { lines: { show: true } },
      yaxis: { lines: { show: false } }
    },
    legend: { show: false },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      y: { formatter: (val: number) => `₹${val.toLocaleString('en-IN')}` }
    }
  };
};
