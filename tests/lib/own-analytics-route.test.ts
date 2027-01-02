import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/hi_/e/route";

const visit = (headers: Record<string, string>): Request =>
  new Request("https://cubby-ui.dev/hi_/e?site=abc", {
    method: "POST",
    headers,
    body: "{}",
  });

describe("passing visits on to our analytics", () => {
  const send = vi.fn();
  beforeEach(() => {
    send.mockReset().mockResolvedValue(Response.json({ view: 5 }));
    vi.stubGlobal("fetch", send);
    vi.stubEnv("STATS_FORWARD_KEY", "the-key");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("names the visitor, and never takes the key or names from the browser", async () => {
    const answer = await POST(
      visit({
        "user-agent": "Firefox",
        "x-real-ip": "1.2.3.4",
        "x-vercel-ip-country": "BR",
        "x-vercel-ip-city": "S%C3%A3o%20Paulo",
        "x-visitor-ip": "9.9.9.9",
        "x-visitor-region": "XX",
        cookie: "secret=1",
      }),
    );
    expect(await answer.json()).toEqual({ view: 5 });
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://stats.joncoronel.com/api/track?site=abc");
    expect(Object.fromEntries(init.headers)).toEqual({
      "user-agent": "Firefox",
      "x-forward-key": "the-key",
      "x-visitor-ip": "1.2.3.4",
      "x-visitor-country": "BR",
      "x-visitor-city": "S%C3%A3o%20Paulo",
    });
  });

  it("sends nothing without the key", async () => {
    vi.stubEnv("STATS_FORWARD_KEY", "");
    expect((await POST(visit({ "x-real-ip": "1.2.3.4" }))).status).toBe(204);
    expect(send).not.toHaveBeenCalled();
  });

  it("answers when our analytics is down", async () => {
    send.mockRejectedValue(new Error("down"));
    expect((await POST(visit({ "x-real-ip": "1.2.3.4" }))).status).toBe(502);
  });
});
