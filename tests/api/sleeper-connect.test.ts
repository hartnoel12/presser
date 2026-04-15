import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetUser, mockGetAuthUser } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockGetAuthUser: vi.fn(),
}));

vi.mock("@/lib/sleeper", () => ({
  getUser: mockGetUser,
  sleeperAvatarUrl: (id: string | null) =>
    id ? `https://sleepercdn.com/avatars/thumbs/${id}` : null,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mockGetAuthUser },
  }),
}));

import { POST } from "@/app/api/sleeper/connect/route";

function req(body: unknown) {
  return new Request("http://localhost/api/sleeper/connect", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/sleeper/connect", () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockGetAuthUser.mockReset();
  });

  it("returns 401 when not authenticated", async () => {
    mockGetAuthUser.mockResolvedValue({ data: { user: null } });
    const res = await POST(req({ username: "mike" }));
    expect(res.status).toBe(401);
  });

  it("returns 400 when username is missing", async () => {
    mockGetAuthUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    const res = await POST(req({}));
    expect(res.status).toBe(400);
  });

  it("returns 404 when Sleeper user is not found", async () => {
    mockGetAuthUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    mockGetUser.mockRejectedValue(new Error("not found"));
    const res = await POST(req({ username: "ghost" }));
    expect(res.status).toBe(404);
  });

  it("returns 200 with sleeper payload on success", async () => {
    mockGetAuthUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    mockGetUser.mockResolvedValue({
      user_id: "sleeper-1",
      username: "mike",
      display_name: "Mike",
      avatar: "abc",
    });
    const res = await POST(req({ username: "mike" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      sleeper_user_id: "sleeper-1",
      sleeper_username: "mike",
      display_name: "Mike",
      avatar_url: "https://sleepercdn.com/avatars/thumbs/abc",
    });
  });
});
