import { API_URL } from "@/config/api";
import { forwardBackendFileResponse } from "@/lib/http/forwardBackendFileResponse";

export function createBackendFileProxyRoute({
  backendPath,
  forwardedRequestHeaderNames = [],
  forwardedResponseHeaderNames = [],
}) {
  return async function proxyBackendFileRequest(incomingRequest) {
    const isBodylessRequest = incomingRequest.method === "GET";
    const requestBody = isBodylessRequest ? undefined : await incomingRequest.text();

    const backendRequestHeaders = { Cookie: incomingRequest.headers.get("cookie") ?? "" };
    if (!isBodylessRequest) backendRequestHeaders["Content-Type"] = "application/json";
    forwardedRequestHeaderNames.forEach((headerName) => {
      const headerValue = incomingRequest.headers.get(headerName);
      if (headerValue) backendRequestHeaders[headerName] = headerValue;
    });

    const backendFileResponse = await fetch(`${API_URL}${backendPath}`, {
      method: incomingRequest.method,
      headers: backendRequestHeaders,
      body: requestBody,
    });

    return forwardBackendFileResponse(backendFileResponse, forwardedResponseHeaderNames);
  };
}
