import "server-only";
import type { JobHandlers } from "./drain";

// Each domain registers only its own known job kinds here.
export const jobHandlers: JobHandlers = new Map();
