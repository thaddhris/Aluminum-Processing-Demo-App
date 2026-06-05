import { useEffect, useMemo } from "react";
import Highcharts from "highcharts";
import HighchartsReact from "highcharts-react-official";
import { Chart as SDKChart } from "@faclon-labs/design-sdk";
import { applyChartTheme } from "@/lib/chartTheme";

export interface ParetoRow {
  /** Category label on the X-axis */
  label: string;
  /** Bar value (units rejected, minutes of downtime, count, ₹ etc.) */
  value: number;
}

export interface ParetoChartProps {
  data: ParetoRow[];
  /** Y-axis label for the bars (e.g. "Rejected units", "Downtime (min)") */
  valueAxisLabel: string;
  /** Formatter for bar value in tooltip (e.g. v => `${v} units`) */
  valueFormat?: (v: number) => string;
  /** Cap rows; rest grouped into "Other". Default 10. Pass 0 to disable. */
  topN?: number;
  /** Bar colour. Defaults to brand amber. */
  barColor?: string;
  /** Optional explicit pixel height. Omit (default) to fill the parent card. */
  height?: number;
  /** Optional click handler — fires with the category label. */
  onCategoryClick?: (label: string) => void;
}

export function ParetoChart({
  data,
  valueAxisLabel,
  valueFormat = (v) => `${v.toLocaleString()}`,
  topN = 10,
  barColor = "#F1893F",
  height,
  onCategoryClick,
}: ParetoChartProps) {
  useEffect(() => { applyChartTheme(); }, []);

  const options = useMemo<Highcharts.Options>(() => {
    const sorted = [...data].sort((a, b) => b.value - a.value);
    let rows = sorted;
    if (topN > 0 && sorted.length > topN) {
      const head = sorted.slice(0, topN);
      const tail = sorted.slice(topN);
      const otherValue = tail.reduce((s, r) => s + r.value, 0);
      rows = otherValue > 0 ? [...head, { label: "Other", value: otherValue }] : head;
    }
    const total = rows.reduce((s, r) => s + r.value, 0) || 1;
    let cum = 0;
    const cumPct = rows.map((r) => { cum += r.value; return +((cum / total) * 100).toFixed(1); });

    return {
      chart: { height: height ?? null, backgroundColor: "transparent" },
      title: { text: undefined },
      credits: { enabled: false },
      xAxis: {
        categories: rows.map((r) => r.label),
        labels: { rotation: -30, style: { fontSize: "12px" } },
      },
      yAxis: [
        { title: { text: valueAxisLabel, style: { fontSize: "12px" } }, labels: { style: { fontSize: "12px" } } },
        {
          opposite: true,
          min: 0,
          max: 100,
          title: { text: "Cumulative %", style: { fontSize: "12px" } },
          labels: { format: "{value}%", style: { fontSize: "12px" } },
          plotLines: [{
            value: 80,
            color: "#8b5cf6",
            dashStyle: "Dash",
            width: 1,
            label: { text: "80%", align: "right", style: { color: "#8b5cf6", fontSize: "12px" } },
            zIndex: 5,
          }],
        },
      ],
      tooltip: { shared: true },
      legend: { enabled: true },
      plotOptions: {
        column: { borderRadius: 3, pointPadding: 0.1 },
        series: onCategoryClick ? {
          cursor: "pointer",
          point: {
            events: {
              click: function () {
                const cat = (this as Highcharts.Point).category as string | undefined;
                if (cat) onCategoryClick(cat);
              },
            },
          },
        } : undefined,
      },
      series: [
        {
          type: "column",
          name: valueAxisLabel,
          data: rows.map((r) => r.value),
          color: barColor,
          yAxis: 0,
          dataLabels: {
            enabled: true,
            format: "{y}",
            style: {
              fontSize: "11px",
              textOutline: "none",
              color: "#e6e8ec",
              fontWeight: "500",
            },
          },
          tooltip: { pointFormatter: function () {
            const p = this as Highcharts.Point & { y: number };
            return `<span style="color:#e6e8ec"><b>${valueFormat(p.y)}</b></span>`;
          } },
        },
        {
          type: "spline",
          name: "Cumulative %",
          data: cumPct,
          color: "#8b5cf6",
          yAxis: 1,
          lineWidth: 2,
          marker: { enabled: true, radius: 3, fillColor: "#8b5cf6" },
          tooltip: { valueSuffix: "%", valueDecimals: 1 },
        },
      ],
    };
  }, [data, valueAxisLabel, valueFormat, topN, barColor, height, onCategoryClick]);

  return (
    <SDKChart>
      <HighchartsReact
        highcharts={Highcharts}
        options={options}
        containerProps={{ style: { width: "100%", height: "100%", minHeight: 320 } }}
      />
    </SDKChart>
  );
}
