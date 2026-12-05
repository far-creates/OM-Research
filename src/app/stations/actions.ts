"use server";

import { revalidatePath } from "next/cache";
import { createStation, locateStationFolder, removeStation } from "@/lib/stations";
import type { StationFormState } from "./state";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createStationAction(
  _previous: StationFormState,
  formData: FormData,
): Promise<StationFormState> {
  const result = createStation({ name: text(formData, "name"), folderPath: text(formData, "folderPath") });
  if (result.ok) {
    revalidatePath("/stations");
    revalidatePath("/");
  }
  return { status: result.ok ? "ok" : "error", message: result.message };
}

export async function locateStationFolderAction(
  _previous: StationFormState,
  formData: FormData,
): Promise<StationFormState> {
  const result = locateStationFolder(text(formData, "id"), text(formData, "folderPath"));
  if (result.ok) {
    revalidatePath("/stations");
    revalidatePath("/");
  }
  return { status: result.ok ? "ok" : "error", message: result.message };
}

export async function removeStationAction(formData: FormData): Promise<void> {
  const result = removeStation(text(formData, "id"));
  if (result.ok) {
    revalidatePath("/stations");
    revalidatePath("/");
  }
}
