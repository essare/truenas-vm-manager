import type { GuestOs, VmCard } from "@/lib/types";

export type VmOsFilter = "all" | "windows" | "linux" | "freebsd";

export const VM_OS_FILTERS = [
  "all",
  "windows",
  "linux",
  "freebsd",
] as const satisfies readonly VmOsFilter[];

export type VmFilters = { query: string; os: VmOsFilter };

export const DEFAULT_VM_FILTERS: VmFilters = { query: "", os: "all" };

const LINUX_FAMILY: ReadonlySet<GuestOs> = new Set<GuestOs>([
  "ubuntu",
  "debian",
  "fedora",
  "centos",
  "rhel",
  "arch",
  "suse",
  "alpine",
  "kali",
  "linux",
  "raspberrypi",
]);

export function osFamilyOf(
  guestOs: GuestOs,
): "windows" | "linux" | "freebsd" | "other" {
  if (guestOs === "windows") return "windows";
  if (guestOs === "freebsd") return "freebsd";
  if (LINUX_FAMILY.has(guestOs)) return "linux";
  return "other";
}

export function hasActiveFilters(filters: VmFilters): boolean {
  return filters.query.trim() !== "" || filters.os !== "all";
}

export function filterVms<
  T extends Pick<VmCard, "name" | "guestOs" | "description">,
>(vms: T[], filters: VmFilters): T[] {
  const query = filters.query.trim().toLowerCase();
  return vms.filter((vm) => {
    if (filters.os !== "all" && osFamilyOf(vm.guestOs) !== filters.os) {
      return false;
    }
    if (!query) return true;
    return (
      vm.name.toLowerCase().includes(query) ||
      (vm.description ?? "").toLowerCase().includes(query)
    );
  });
}
