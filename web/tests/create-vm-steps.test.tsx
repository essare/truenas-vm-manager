import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";

import { MediaStep } from "@/components/create-vm/media-step";
import type { VmCreateOptions } from "@/lib/types";
import {
  createDefaultDraft,
  draftToCreateRequest,
  guestOsPatch,
} from "@/lib/vm-draft";

afterEach(cleanup);

const options: VmCreateOptions = {
  nics: [],
  datasets: [],
  availableMemoryBytes: 0,
  cpuModels: [],
  gpus: [],
  isos: [
    {
      path: "/mnt/iso/a.iso",
      name: "a.iso",
      guestOs: "unknown",
      sizeBytes: null,
    },
  ],
  isoMediaPath: null,
  displayBindChoices: [],
  plans: [],
};

describe("MediaStep", () => {
  test("shows settings guidance when ISO path is unset", () => {
    render(
      <MemoryRouter>
        <MediaStep
          draft={createDefaultDraft("linux")}
          onChange={vi.fn()}
          options={options}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByRole("button", { name: /skip/i })).toBeInTheDocument();
    expect(screen.queryByText("a.iso")).not.toBeInTheDocument();
  });
});

describe("confirm defaults / custom cpu", () => {
  function ready() {
    const d = createDefaultDraft("linux");
    d.name = "vm";
    d.displayPassword = "secret12";
    d.diskDataset = "tank/vms";
    d.networkNic = "br0";
    return d;
  }

  test("startAfterCreate is true by default in request", () => {
    expect(draftToCreateRequest(ready()).startAfterCreate).toBe(true);
  });

  test("custom cpu and explicit disk/adapter are sent", () => {
    const d = { ...ready(), customCpu: true, customVcpus: 4, diskMode: "AHCI" as const };
    const req = draftToCreateRequest(d);
    expect(req.cpu).toMatchObject({ vcpus: 4, memoryMiB: 4096 });
    expect(req.disk.mode).toBe("AHCI");
  });

  test("guest OS change resets disk and adapter defaults", () => {
    expect(guestOsPatch("windows")).toMatchObject({
      diskMode: "AHCI",
      adapterType: "E1000",
    });
  });
});
