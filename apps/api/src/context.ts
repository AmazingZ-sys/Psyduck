import type { AdminRole, AdminStatus } from "@psyduck/contracts";

export type AdminActor = {
  userId: string;
  email: string;
  name: string;
  role: AdminRole;
  status: AdminStatus;
  sessionId: string;
  sessionExpiresAt: string;
};

export type AppBindings = {
  Variables: {
    requestId: string;
    securityEvent?: string;
    adminActor?: AdminActor;
  };
};
