import { afterEach, describe, expect, it, vi } from "vitest";
import { healthUrl, pingHealth, ServerConnection } from "./connection";
import { primeRenderWake } from "../app/renderWake";
import { ApiClient } from "../infrastructure/http";
const live = () =>
  new Response(JSON.stringify({ status: "live" }), {
    headers: { "Content-Type": "application/json" },
  });
afterEach(() => vi.useRealTimers());
describe("server connection", () => {
  it("uses the API origin health endpoint and shares a bounded wake-up probe", async () => {
    vi.useFakeTimers();
    const transport = vi
      .fn()
      .mockResolvedValueOnce(new Response("Starting", { status: 503 }))
      .mockResolvedValueOnce(new Response("Starting", { status: 200 }))
      .mockImplementation(async () => live());
    const service = new ServerConnection(
      "https://api.example.test/health/live",
      transport,
      () => true,
    );
    const first = service.ensureReady();
    const second = service.ensureReady();
    expect(first).toBe(second);
    await vi.advanceTimersByTimeAsync(3500);
    await first;
    expect(transport).toHaveBeenCalledTimes(3);
    expect(
      transport.mock.calls.every(
        ([, options]) =>
          options.method === "GET" &&
          !options.body &&
          options.credentials === "omit",
      ),
    ).toBe(true);
    expect(service.getSnapshot()).toMatchObject({
      warming: false,
      problem: null,
      pending: 0,
    });
    await service.ensureReady();
    expect(transport).toHaveBeenCalledTimes(3);
    expect(healthUrl("https://api.example.test/api/v1")).toBe(
      "https://api.example.test/health/live",
    );
    expect(healthUrl("/api/v1")).toBe("/health/live");
  });
  it("stops after its deadline and does not keep the host awake while idle", async () => {
    vi.useFakeTimers();
    const transport = vi.fn(
      async () => new Response("Unavailable", { status: 503 }),
    );
    const service = new ServerConnection(
      "/health/live",
      transport,
      () => true,
      2500,
    );
    const pending = service.ensureReady().catch((error) => error);
    await vi.advanceTimersByTimeAsync(2600);
    expect(await pending).toMatchObject({ status: 0 });
    const count = transport.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(transport).toHaveBeenCalledTimes(count);
    expect(service.getSnapshot()).toMatchObject({
      warming: false,
      problem: "unavailable",
    });
  });
  it("reports an outage but never automatically replays a failed write", async () => {
    const transport = vi.fn(async () => {
      throw new TypeError("offline");
    });
    const monitor = new ServerConnection(
      "/health/live",
      transport,
      () => false,
    );
    const api = new ApiClient("/api/v1", transport);
    api.setConnection(monitor);
    await expect(
      api.request("/notes", { method: "POST", body: { title: "kept" } }),
    ).rejects.toMatchObject({ status: 0 });
    expect(transport).toHaveBeenCalledOnce();
    expect(monitor.getSnapshot()).toMatchObject({
      problem: "offline",
      pending: 0,
    });
  });
});

describe("pingHealth (Render keep-wake probe)", () => {
  it("returns the health status on 2xx and swallows failures", async () => {
    const ok = vi.fn(
      () =>
        Promise.resolve(
          new Response(JSON.stringify({ status: "live" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        ),
    );
    vi.stubGlobal("fetch", ok);
    expect(await pingHealth("https://api.example.test/health/live")).toBe(200);
    vi.unstubAllGlobals();

    // A network/timeout failure must be swallowed, never thrown.
    const failing = vi.fn(() => Promise.reject(new TypeError("offline")));
    vi.stubGlobal("fetch", failing);
    expect(await pingHealth("https://api.example.test/health/live")).toBe(
      undefined,
    );
    vi.unstubAllGlobals();
  });
});

describe("primeRenderWake (pre-wake the spun-down backend)", () => {
  it("registers listeners and pings when the browser is available", async () => {
    const addListener = vi.fn();
    const pings: string[] = [];
    vi.stubGlobal(
      "window",
      { addEventListener: vi.fn() },
    );
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        addEventListener: addListener,
        visibilityState: "visible",
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        pings.push(String(url));
        return Promise.resolve(
          new Response(JSON.stringify({ status: "live" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }),
    );
    primeRenderWake();
    await Promise.resolve();
    // Initial load ping fired once to /health/live.
    expect(pings.some((url) => url.includes("/health/live"))).toBe(true);
    // Re-wake on tab focus/visibility.
    const handlers = new Map(
      addListener.mock.calls.map(([type, fn]) => [type, fn]),
    );
    handlers.get("visibilitychange")?.call({ document: globalThis.document });
    await Promise.resolve();
    expect(pings.filter((url) => url.includes("/health/live")).length).toBe(
      2,
    );
    vi.unstubAllGlobals();
  });
});
