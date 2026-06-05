import Highcharts from "highcharts";

export function applyChartTheme() {
  // Only meaningful on the client — SSR has no CSS vars so colours would fall
  // back to defaults. No latch: callers can re-apply after HMR or palette
  // changes; Highcharts.setOptions is a merge so this is idempotent.
  if (typeof window === "undefined") return;

  const css = (name: string, fallback: string) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  };

  // Dark-theme fallbacks (the app forces dark mode).
  const fg = css("--foreground", "#e6e8ec");
  const muted = css("--muted-foreground", "#9aa3b2");
  const border = css("--border", "#1f2937");
  const popover = css("--popover", "#0b1220");

  Highcharts.setOptions({
    colors: ["#3CC2C0", "#00AAFF", "#A78BFA", "#F1893F", "#EF4444", "#10B981", "#6366F1"],
    chart: {
      backgroundColor: "transparent",
      style: { fontFamily: "Inter, system-ui, sans-serif", color: fg },
      spacing: [12, 12, 12, 12],
    },
    title: { style: { fontSize: "14px", fontWeight: "600", color: fg } },
    subtitle: { style: { color: muted, fontSize: "12px" } },
    xAxis: {
      gridLineWidth: 0,
      lineColor: border,
      tickColor: border,
      labels: { style: { color: muted, fontSize: "12px" } },
      title: { style: { color: muted, fontSize: "12px" } },
    },
    yAxis: {
      gridLineColor: border,
      gridLineDashStyle: "Dash",
      labels: { style: { color: muted, fontSize: "12px" } },
      title: { style: { color: muted, fontSize: "12px" } },
    },
    legend: {
      align: "center",
      verticalAlign: "bottom",
      layout: "horizontal",
      // Match SDK scrollable-legend look: 10px solid circles + 14px medium-weight
      // black labels, centered. `squareSymbol:true` + `symbolRadius:5` on a
      // 10×10 square = perfect circle.
      symbolRadius: 5,
      symbolWidth: 10,
      symbolHeight: 10,
      squareSymbol: true,
      itemStyle: { color: "#000000", fontWeight: "500", fontSize: "12px" },
      itemHoverStyle: { color: "#3CC2C0" },
      itemDistance: 24,
      itemMarginTop: 4,
      itemMarginBottom: 4,
    },
    tooltip: {
      backgroundColor: popover,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      shadow: false,
      style: { color: fg, fontSize: "12px" },
      // Highcharts injects inline `color` on the header/category text — force light.
      headerFormat: `<span style="color:${fg};font-weight:600">{point.key}</span><br/>`,
    },
    plotOptions: {
      series: {
        animation: { duration: 600 },
        dataLabels: { style: { color: fg, textOutline: "none", fontWeight: "500" } },
      },
      column: { borderRadius: 4, borderWidth: 0 },
      bar:    { borderRadius: 4, borderWidth: 0 },
      pie:    { borderColor: popover, borderWidth: 1 },
      line:   { marker: { lineColor: popover } },
      spline: { marker: { lineColor: popover } },
    },
    credits: { enabled: false },
    // Hide the Highcharts export hamburger menu across every chart.
    exporting: { enabled: false },
    navigation: { menuStyle: { display: "none" } },
  } as Highcharts.Options);
}

export function fmtHHMM(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h}:${String(m).padStart(2, "0")}`;
}
