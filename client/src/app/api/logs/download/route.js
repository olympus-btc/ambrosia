import { createBackendFileProxyRoute } from "@/lib/http/createBackendFileProxyRoute";

export const dynamic = "force-dynamic";

export const GET = createBackendFileProxyRoute({ backendPath: "/logs/download" });
