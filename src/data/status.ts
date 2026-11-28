import { STARTUP_STAGES } from "./schema";
import type { Startup } from "./types";

const EXIT_LABEL = { acquired: "Acquired", public: "Public", "shut-down": "Shut down" } as const;

/** How a startup exited, from its status; null while it is active. */
export const exitLabel = (s: Pick<Startup, "status">) => (s.status === "active" ? null : EXIT_LABEL[s.status]);

/** Stages an active startup can be at: every stage except the exit ones. */
export const ACTIVE_STAGES = STARTUP_STAGES.filter((s) => s !== "Public" && s !== "Acquired");
