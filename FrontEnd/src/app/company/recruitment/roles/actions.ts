"use server";

import { revalidatePath } from "next/cache";
import { updateRoleStatusServer } from "@/lib/apiServer";

function revalidateRolePages(roleId?: string) {
  revalidatePath("/company/recruitment/roles");
  revalidatePath("/fr/company/recruitment/roles");
  revalidatePath("/en/company/recruitment/roles");
  if (roleId) {
    revalidatePath(`/company/recruitment/roles/${roleId}`);
    revalidatePath(`/fr/company/recruitment/roles/${roleId}`);
    revalidatePath(`/en/company/recruitment/roles/${roleId}`);
  }
}

export async function publishRoleAction(roleId: string): Promise<boolean> {
  const result = await updateRoleStatusServer(roleId, "ACTIVE");
  revalidateRolePages(roleId);
  return !!result;
}

export async function stopRoleAction(roleId: string): Promise<boolean> {
  const result = await updateRoleStatusServer(roleId, "CLOSED");
  revalidateRolePages(roleId);
  return !!result;
}

export async function cancelRoleAction(roleId: string): Promise<boolean> {
  const result = await updateRoleStatusServer(roleId, "CANCELLED");
  revalidateRolePages(roleId);
  return !!result;
}

export async function deleteRoleAction(roleId: string): Promise<boolean> {
  const { deleteRoleServer } = await import("@/lib/apiServer");
  const result = await deleteRoleServer(roleId);
  revalidateRolePages(roleId);
  return !!result;
}
