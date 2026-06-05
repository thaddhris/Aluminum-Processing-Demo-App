import { DatePicker, type DateRange as SDKDateRange } from "@faclon-labs/design-sdk";

export type DateRangePreset = "7d" | "30d" | "3m" | "6m" | "1y" | "custom";

export interface DateRange {
  /** ISO date string (yyyy-mm-dd) */
  start: string;
  /** ISO date string (yyyy-mm-dd) */
  end: string;
  preset: DateRangePreset;
}

const PRESETS: { key: Exclude<DateRangePreset, "custom">; label: string; days: number }[] = [
  { key: "7d",  label: "Last 7 days",   days: 7 },
  { key: "30d", label: "Last 30 days",  days: 30 },
  { key: "3m",  label: "Last 3 months", days: 90 },
  { key: "6m",  label: "Last 6 months", days: 180 },
  { key: "1y",  label: "Last 1 year",   days: 365 },
];

const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const fromISODate = (iso: string) => new Date(`${iso}T00:00:00`);

export function rangeFromPreset(preset: DateRangePreset): DateRange {
  const end = new Date();
  const p = PRESETS.find((x) => x.key === preset);
  const start = new Date(end);
  start.setDate(end.getDate() - (p?.days ?? 30));
  return { start: toISODate(start), end: toISODate(end), preset };
}

export const DEFAULT_RANGE: DateRange = rangeFromPreset("30d");

function fmtPretty(iso: string) {
  return fromISODate(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" });
}

export function rangeLabel(r: DateRange): string {
  if (r.preset !== "custom") {
    return PRESETS.find((p) => p.key === r.preset)?.label ?? "Last 30 days";
  }
  return `${fmtPretty(r.start)} → ${fmtPretty(r.end)}`;
}

const SDK_PRESETS = PRESETS.map((p) => ({ label: p.label, value: p.key }));

export function DateRangePicker({
  value, onChange, className,
}: {
  value: DateRange;
  onChange: (r: DateRange) => void;
  className?: string;
}) {
  const sdkValue: SDKDateRange = {
    start: fromISODate(value.start),
    end: fromISODate(value.end),
  };

  const handlePresetSelect = (v: string) => {
    if (v === "custom") return;
    onChange(rangeFromPreset(v as DateRangePreset));
  };

  const handleRangeChange = (r: SDKDateRange | null) => {
    if (!r) return;
    onChange({
      start: toISODate(r.start),
      end: toISODate(r.end),
      preset: "custom",
    });
  };

  return (
    <DatePicker
      mode="range"
      rangeValue={sdkValue}
      onRangeChange={handleRangeChange}
      presets={SDK_PRESETS}
      selectedPreset={value.preset}
      onPresetSelect={handlePresetSelect}
      showPresets
      className={className}
    />
  );
}
