export function AppBackup_split(file: Record<string, unknown>): {
  storage: Record<string, unknown>;
  nutrition: unknown;
} {
  const { nutrition, ...storage } = file;
  return { storage, nutrition };
}
