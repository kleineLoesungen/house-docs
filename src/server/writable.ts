/** Finds out whether the app may write where it has to. */
import { access, constants } from "node:fs/promises";
import { join } from "node:path";

const WRITTEN_FOLDERS = ["design", "assets/textures"];
const NOT_WRITABLE_CODES = new Set(["EACCES", "EPERM", "EROFS"]);

export function isNotWritable(cause: unknown): boolean {
  return cause instanceof Error && "code" in cause && NOT_WRITABLE_CODES.has(String(cause.code));
}

/** Missing folders are fine, because they are created when something is saved. */
export async function findUnwritableFolders(houseDir: string): Promise<string[]> {
  const results = await Promise.all(
    WRITTEN_FOLDERS.map((folder) =>
      access(join(houseDir, folder), constants.W_OK).then(
        () => [],
        (cause) => (isNotWritable(cause) ? [folder] : []),
      ),
    ),
  );
  return results.flat();
}
