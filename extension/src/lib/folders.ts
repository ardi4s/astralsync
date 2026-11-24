import { getConfig, type ExtensionConfig } from "./config";
import type { VaultFolder } from "./folderTree";
import { VaultError, failMessage, vaultFetch } from "./vault";

export type CreateFolderResult =
  | { ok: true; folder: VaultFolder }
  | { ok: false; message: string };

/** The reason a folder was refused, in words. The folder name is not repeated. */
function folderFailure(error: unknown): string {
  if (error instanceof VaultError) {
    if (error.status === 409) return "A folder with this name already exists there.";
    if (error.status === 400 || error.status === 422) {
      return "The vault does not accept that folder name or place. Folders nest up to 8 levels.";
    }
    return failMessage(error.code);
  }
  return failMessage("server");
}

/** Creates a folder under `parentId` (empty for the top level). Never throws. */
export async function createFolder(
  name: string,
  parentId: string | null,
  fetchImpl?: typeof fetch,
  known?: ExtensionConfig,
): Promise<CreateFolderResult> {
  try {
    const config = known ?? (await getConfig());
    const reply = await vaultFetch<{ folder: VaultFolder }>(
      config,
      "/api/folders",
      { method: "POST", body: JSON.stringify({ name: name.trim(), parentId: parentId || null }) },
      fetchImpl,
    );
    return { ok: true, folder: reply.folder };
  } catch (error) {
    return { ok: false, message: folderFailure(error) };
  }
}
