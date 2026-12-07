export const VM_PLANS = [
  {
    id: "1c-1g",
    label: "1 vCPU · 1 GiB",
    vcpus: 1,
    cores: 1,
    threads: 1,
    memoryMiB: 1024,
  },
  {
    id: "1c-2g",
    label: "1 vCPU · 2 GiB",
    vcpus: 1,
    cores: 1,
    threads: 1,
    memoryMiB: 2048,
  },
  {
    id: "2c-2g",
    label: "2 vCPU · 2 GiB",
    vcpus: 2,
    cores: 1,
    threads: 1,
    memoryMiB: 2048,
  },
  {
    id: "2c-4g",
    label: "2 vCPU · 4 GiB",
    vcpus: 2,
    cores: 1,
    threads: 1,
    memoryMiB: 4096,
  },
  {
    id: "4c-8g",
    label: "4 vCPU · 8 GiB",
    vcpus: 4,
    cores: 1,
    threads: 1,
    memoryMiB: 8192,
  },
] as const;

export type VmPlanId = (typeof VM_PLANS)[number]["id"];