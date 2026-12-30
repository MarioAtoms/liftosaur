type IFile = Record<string, unknown> | undefined;

export function AppBackup_split(file: unknown): { storage: IFile; nutrition: unknown } {
  if (typeof file !== "object" || file == null || Array.isArray(file)) {
    return { storage: file as IFile, nutrition: undefined };
  }
  const { nutrition, ...storage } = file as Record<string, unknown>;
  return { storage, nutrition };
}
