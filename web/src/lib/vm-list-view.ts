export type VmListView = "cards" | "list";

export const VM_LIST_VIEW_STORAGE_KEY = "vm-list-view";

export const VM_LIST_VIEWS = ["cards", "list"] as const satisfies readonly VmListView[];

export function parseVmListView(raw: string | null): VmListView {
  if (raw === "cards" || raw === "list") return raw;
  if (raw === "compact") return "cards";
  return "cards";
}

export function readVmListView(): VmListView {
  try {
    return parseVmListView(localStorage.getItem(VM_LIST_VIEW_STORAGE_KEY));
  } catch {
    return "cards";
  }
}

export function writeVmListView(view: VmListView): void {
  try {
    localStorage.setItem(VM_LIST_VIEW_STORAGE_KEY, view);
  } catch {
    // ignore quota / private mode
  }
}