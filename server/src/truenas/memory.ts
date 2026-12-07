export function normalizeMemoryBytes(memory: number | undefined): number {
  if (memory == null || memory <= 0) return 0;
  if (memory < 1e9) return memory * 1024 ** 2;
  return memory;
}