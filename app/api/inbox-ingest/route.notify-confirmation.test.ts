import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

// The notify-me confirmation email (bug 2026-11-11, last part): its "Resubmit any time" link named
// ridewitus.witus.online, a host with no DNS record, and it signed off with an em dash. The link
// now comes from SITE_URL (lib/site-meta.ts), like the waitlist confirmation.

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: () => {} };
});

const mail = vi.hoisted(() => ({ list: [] as Array<{ to: unknown; subject: string; text: string }> }));
vi.mock("@/lib/mailgun", () => ({
  getBamNotifyEmail: () => "alerts@example.com",
  sendMail: async (m: { to: unknown; subject: string; text: string }) => {
    mail.list.push(m);
    return { ok: true, stubbed: true };
  },
}));

import { SITE_URL } from "@/lib/site-meta";
import { POST } from "./route";

beforeEach(() => {
  mail.list = [];
});

afterEach(() => {
  vi.restoreAllMocks();
});

function post(body: unknown): NextRequest {
  return new Request("http://localhost/api/inbox-ingest", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe("class_notify_signup confirmation email", () => {
  it("links to the site's own origin and signs off without a dash character", async () => {
    const res = await POST(
      post({ form_type: "class_notify_signup", email: "rider@example.com", selected_all: true }),
    );
    expect(res.status).toBe(200);

    const confirmation = mail.list.find((m) => m.to === "rider@example.com");
    expect(confirmation).toBeDefined();
    const text = confirmation!.text;

    expect(text).toContain(`Resubmit any time at ${SITE_URL}/tune-in `);
    expect(text).not.toContain("ridewitus.witus.online");
    expect(text).not.toMatch(/[\u2013\u2014]/);
    expect(text.trimEnd().endsWith("RideWitUS")).toBe(true);
  });
});
