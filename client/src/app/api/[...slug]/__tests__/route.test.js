/**
 * @jest-environment node
 */
import { API_URL } from "@/config/api";

import { DELETE, GET, POST } from "../route";

function routeParamsFor(slug) {
  return { params: Promise.resolve({ slug }) };
}

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

describe("api proxy route — forwarding the request to the backend", () => {
  it("preserves the exact bytes of a POST body that is not valid UTF-8", async () => {
    const nonUtf8Bytes = new Uint8Array([0xff, 0xfe, 0x00, 0x01, 0x80, 0x81]);
    const fetchMock = jest.fn().mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    global.fetch = fetchMock;

    const incomingRequest = new Request("http://localhost/api/initial-setup/restore", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=ambrosia" },
      body: nonUtf8Bytes,
    });

    await POST(incomingRequest, routeParamsFor(["initial-setup", "restore"]));

    const [, forwardedOptions] = fetchMock.mock.calls[0];
    expect(new Uint8Array(forwardedOptions.body)).toEqual(nonUtf8Bytes);
  });

  it("forwards a JSON POST body unchanged", async () => {
    const fetchMock = jest.fn().mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    global.fetch = fetchMock;

    const incomingRequest = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "legacy-user", pin: "1234" }),
    });

    await POST(incomingRequest, routeParamsFor(["auth", "login"]));

    const [forwardedUrl, forwardedOptions] = fetchMock.mock.calls[0];
    expect(forwardedUrl).toBe(`${API_URL}/auth/login`);
    expect(Buffer.from(forwardedOptions.body).toString("utf-8")).toBe(JSON.stringify({ name: "legacy-user", pin: "1234" }));
  });

  it("does not attach a body to a GET request", async () => {
    const fetchMock = jest.fn().mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    global.fetch = fetchMock;

    const incomingRequest = new Request("http://localhost/api/users/me", { method: "GET" });

    await GET(incomingRequest, routeParamsFor(["users", "me"]));

    const [, forwardedOptions] = fetchMock.mock.calls[0];
    expect(forwardedOptions.body).toBeUndefined();
  });

  it("excludes the origin header but keeps other forwarded headers", async () => {
    const fetchMock = jest.fn().mockResolvedValue(new Response(null, { status: 204 }));
    global.fetch = fetchMock;

    const incomingRequest = new Request("http://localhost/api/orders/order-1", {
      method: "DELETE",
      headers: { origin: "http://localhost:3000", "x-backup-operation-id": "op-1" },
    });

    await DELETE(incomingRequest, routeParamsFor(["orders", "order-1"]));

    const [, forwardedOptions] = fetchMock.mock.calls[0];
    expect(forwardedOptions.headers.get("origin")).toBeNull();
    expect(forwardedOptions.headers.get("x-backup-operation-id")).toBe("op-1");
  });
});

describe("api proxy route — building the response", () => {
  it("forwards the backend's JSON body and status", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Invalid credentials" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );

    const proxiedResponse = await POST(
      new Request("http://localhost/api/auth/login", { method: "POST", body: "{}" }),
      routeParamsFor(["auth", "login"]),
    );

    expect(proxiedResponse.status).toBe(401);
    expect(await proxiedResponse.json()).toEqual({ message: "Invalid credentials" });
  });

  it("forwards a 204 response without a body", async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response(null, { status: 204 }));

    const proxiedResponse = await DELETE(
      new Request("http://localhost/api/orders/order-1", { method: "DELETE" }),
      routeParamsFor(["orders", "order-1"]),
    );

    expect(proxiedResponse.status).toBe(204);
  });

  it("forwards multiple Set-Cookie headers from the backend", async () => {
    const backendResponseHeaders = new Headers();
    backendResponseHeaders.append("Set-Cookie", "accessToken=abc; HttpOnly");
    backendResponseHeaders.append("Set-Cookie", "refreshToken=def; HttpOnly");
    backendResponseHeaders.set("content-type", "application/json");
    global.fetch = jest.fn().mockResolvedValue(new Response("{}", { status: 200, headers: backendResponseHeaders }));

    const proxiedResponse = await POST(
      new Request("http://localhost/api/auth/login", { method: "POST", body: "{}" }),
      routeParamsFor(["auth", "login"]),
    );

    expect(proxiedResponse.headers.getSetCookie()).toEqual(["accessToken=abc; HttpOnly", "refreshToken=def; HttpOnly"]);
  });
});

describe("api proxy route — when the backend is unreachable", () => {
  it("responds with a 500 describing the fetch failure", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("connect ECONNREFUSED"));

    const proxiedResponse = await GET(
      new Request("http://localhost/api/users/me", { method: "GET" }),
      routeParamsFor(["users", "me"]),
    );

    expect(proxiedResponse.status).toBe(500);
    expect(await proxiedResponse.json()).toEqual({ error: "Failed to fetch", details: "connect ECONNREFUSED" });
  });
});
