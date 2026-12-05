export type StationFormState = { status: "idle" | "ok" | "error"; message: string };

export const initialStationState: StationFormState = { status: "idle", message: "" };
