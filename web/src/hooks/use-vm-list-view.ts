import { useState } from "react";

import {
  readVmListView,
  writeVmListView,
  type VmListView,
} from "@/lib/vm-list-view";

export function useVmListView() {
  const [view, setViewState] = useState<VmListView>(() => readVmListView());

  function setView(next: VmListView) {
    writeVmListView(next);
    setViewState(next);
  }

  return { view, setView };
}
