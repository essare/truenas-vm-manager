export const stateLabels: Record<string, string> = {
  RUNNING: "Running",
  STOPPED: "Powered off",
  SUSPENDED: "Suspended",
};

export function humanizeMemory(memoryBytes: number) {
  const gib = 1024 ** 3;
  const value =
    memoryBytes >= gib ? memoryBytes / gib : memoryBytes / 1024 ** 2;
  const unit = memoryBytes >= gib ? "GiB" : "MiB";
  return `${Number(value.toFixed(1))} ${unit}`;
}

export function stateDotClass(state: string) {
  if (state === "RUNNING") {
    return "bg-emerald-500";
  }
  if (state === "STOPPED") {
    return "bg-rose-500";
  }
  if (state === "SUSPENDED") {
    return "bg-amber-500";
  }
  return "bg-muted-foreground";
}
