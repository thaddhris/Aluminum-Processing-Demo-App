import { useState } from "react";
import {
  SelectInput as SDKSelectInput,
  DropdownMenu as SDKDropdownMenu,
  ActionListItem as SDKActionListItem,
} from "@faclon-labs/design-sdk";
import { PLANTS } from "@/lib/mock-data";

export function PlantSelector({
  value,
  onChange,
  label = "View",
}: {
  value: string | undefined;
  onChange: (id: string | undefined) => void;
  label?: string;
}) {
  const items: { id: string | undefined; label: string }[] = [
    { id: undefined, label: "All Plants" },
    ...PLANTS.map((p) => ({ id: p.id, label: p.name })),
  ];

  const selectedLabel = items.find((it) => (it.id ?? "") === (value ?? ""))?.label ?? "All Plants";
  const [open, setOpen] = useState(false);

  return (
    <div className="ml-auto w-[250px] plant-select-compact">
      <SDKSelectInput
        label={label || "Plant"}
        value={selectedLabel}
        isOpen={open}
        onOpenChange={setOpen}
      >
        <SDKDropdownMenu>
          {items.map((it) => (
            <SDKActionListItem
              key={it.label}
              title={it.label}
              selectionType="Single"
              isSelected={(it.id ?? "") === (value ?? "")}
              onClick={() => {
                onChange(it.id);
                setOpen(false);
              }}
            />
          ))}
        </SDKDropdownMenu>
      </SDKSelectInput>
    </div>
  );
}
