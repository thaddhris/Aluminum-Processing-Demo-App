import * as React from "react";
import { Tabs as SDKTabs, TabItem as SDKTabItem } from "@faclon-labs/design-sdk";

interface TabsCtx {
  selected: string | undefined;
  setSelected: (value: string) => void;
}

const Ctx = React.createContext<TabsCtx | null>(null);
const useCtx = () => {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("Tabs.* must be rendered inside <Tabs>");
  return v;
};

interface TabsProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  children: React.ReactNode;
}

function Tabs({ value, defaultValue, onValueChange, className, children }: TabsProps) {
  const isControlled = value !== undefined;
  const [internal, setInternal] = React.useState<string | undefined>(defaultValue);
  const selected = isControlled ? value : internal;
  const setSelected = (v: string) => {
    if (!isControlled) setInternal(v);
    onValueChange?.(v);
  };
  return (
    <Ctx.Provider value={{ selected, setSelected }}>
      <div className={className}>{children}</div>
    </Ctx.Provider>
  );
}

interface TabsListProps {
  className?: string;
  children: React.ReactNode;
}

function TabsList({ className, children }: TabsListProps) {
  const { selected, setSelected } = useCtx();
  return (
    <SDKTabs
      variant="Filled"
      size="Medium"
      value={selected}
      onChange={setSelected}
      className={className}
    >
      {children}
    </SDKTabs>
  );
}

interface TabsTriggerProps {
  value: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

function TabsTrigger({ value, disabled, className, children }: TabsTriggerProps) {
  const label = typeof children === "string"
    ? children
    : React.Children.toArray(children).map((c) => (typeof c === "string" ? c : "")).join("");
  return <SDKTabItem value={value} label={label} isDisabled={disabled} className={className} />;
}
TabsTrigger.displayName = "TabsTrigger";

interface TabsContentProps {
  value: string;
  className?: string;
  children: React.ReactNode;
}

function TabsContent({ value, className, children }: TabsContentProps) {
  const { selected } = useCtx();
  if (selected !== value) return null;
  return <div className={className}>{children}</div>;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
