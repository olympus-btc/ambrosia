/**
 * @jest-environment node
 */
import { createBackendFileProxyRoute } from "../createBackendFileProxyRoute";

describe("createBackendFileProxyRoute", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("forwards a POST request's cookie, body, and requested extra headers to the backend", async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      new Response("zip-bytes", {
        status: 200,
        headers: { "Content-Disposition": "attachment; filename=backup.zip" },
      }),
    );
    global.fetch = fetchMock;

    const proxyBackupExport = createBackendFileProxyRoute({
      backendPath: "/backup/export",
      forwardedRequestHeaderNames: ["x-backup-operation-id"],
      forwardedResponseHeaderNames: ["x-backup-total-bytes"],
    });
    const incomingRequest = new Request("http://localhost/api/backup/export", {
      method: "POST",
      headers: { cookie: "session=abc", "x-backup-operation-id": "op-1" },
      body: JSON.stringify({ password: "secret" }),
    });

    const proxiedResponse = await proxyBackupExport(incomingRequest);

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:9154/backup/export", {
      method: "POST",
      headers: {
        Cookie: "session=abc",
        "Content-Type": "application/json",
        "x-backup-operation-id": "op-1",
      },
      body: JSON.stringify({ password: "secret" }),
    });
    expect(proxiedResponse.headers.get("content-disposition")).toBe("attachment; filename=backup.zip");
  });

  it("sends a GET request without a body or a content-type header", async () => {
    const fetchMock = jest.fn().mockResolvedValue(new Response("log-bytes", { status: 200 }));
    global.fetch = fetchMock;

    const proxyLogsDownload = createBackendFileProxyRoute({ backendPath: "/logs/download" });
    const incomingRequest = new Request("http://localhost/api/logs/download", {
      method: "GET",
      headers: { cookie: "session=abc" },
    });

    await proxyLogsDownload(incomingRequest);

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:9154/logs/download", {
      method: "GET",
      headers: { Cookie: "session=abc" },
      body: undefined,
    });
  });

  it("does not forward a header that was not explicitly requested", async () => {
    const fetchMock = jest.fn().mockResolvedValue(new Response("zip-bytes", { status: 200 }));
    global.fetch = fetchMock;

    const proxyAutomationLatest = createBackendFileProxyRoute({ backendPath: "/backup/automation/latest" });
    const incomingRequest = new Request("http://localhost/api/backup/automation/latest", {
      method: "POST",
      headers: { cookie: "session=abc", "x-backup-operation-id": "op-1" },
      body: "{}",
    });

    await proxyAutomationLatest(incomingRequest);

    const sentHeaders = fetchMock.mock.calls[0][1].headers;
    expect(sentHeaders["x-backup-operation-id"]).toBeUndefined();
  });
});
