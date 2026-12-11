import { createBackendFileProxyRoute } from "@/lib/http/createBackendFileProxyRoute";

export const POST = createBackendFileProxyRoute({ backendPath: "/backup/automation/latest" });
