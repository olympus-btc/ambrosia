import { createBackendFileProxyRoute } from "@/lib/http/createBackendFileProxyRoute";

export const POST = createBackendFileProxyRoute({
  backendPath: "/backup/export",
  forwardedRequestHeaderNames: ["x-backup-operation-id"],
  forwardedResponseHeaderNames: ["x-backup-total-bytes"],
});
