/**
 * Internal messages (visibility = "internal") are between company members only: the
 * candidate must neither see them nor change their read state.
 */
jest.mock("@/config/supabase", () => jest.requireActual("./support/fake-supabase").supabaseModule);

import { getMessages, listThreads, markRead } from "@/modules/messages/messages.controller";
import { fakeSupabase, runHandlers, type Row } from "./support/fake-supabase";

const INTERNAL_NOTE = "Note interne : prétentions salariales trop hautes";

function seed(): void {
  fakeSupabase.reset(
    {
      applications: [
        {
          id: "app-b",
          candidate_id: "cand-1",
          status: "INTERVIEW",
          roles: {
            institution_id: "inst-b",
            role_dna: { full_form_json: { title: "Backend Engineer" } },
            institutions: { name: "B Corp" },
          },
        },
      ],
      institution_members: [
        { user_id: "hr-b", institution_id: "inst-b", status: "ACTIVE", role_specialization: "HR_LEAD", custom_role_id: null },
        { user_id: "hr-b2", institution_id: "inst-b", status: "ACTIVE", role_specialization: "HR_LEAD", custom_role_id: null },
      ],
      message_threads: [
        { id: "thread-b", application_id: "app-b", created_at: "2026-12-10T09:00:00.000Z", last_message_at: "2026-12-10T10:02:00.000Z" },
      ],
      messages: [
        { id: "m1", thread_id: "thread-b", sender_id: "hr-b", content: "Êtes-vous disponible jeudi ?", visibility: "external", sent_at: "2026-12-10T10:00:00.000Z", read_at: null },
        { id: "m2", thread_id: "thread-b", sender_id: "cand-1", content: "Oui, jeudi me va.", visibility: "external", sent_at: "2026-12-10T10:01:00.000Z", read_at: null },
        { id: "m3", thread_id: "thread-b", sender_id: "hr-b2", content: INTERNAL_NOTE, visibility: "internal", sent_at: "2026-12-10T10:02:00.000Z", read_at: null },
      ],
    },
    {
      embeds: {
        message_threads: {
          applications: (row, db) => db.row("applications", row.application_id as string) ?? null,
          messages: (row, db) => db.rows("messages").filter((message) => message.thread_id === row.id),
        },
      },
    }
  );
}

function actor(userId: string, institutionId?: string): Row {
  return {
    headers: { "x-workspace-id": institutionId ?? "individual" },
    user: {
      id: userId,
      email: `${userId}@example.test`,
      institutionId,
      activeInstitutionId: institutionId ?? null,
      isSuperAdmin: false,
    },
  };
}

const readAt = (id: string) => fakeSupabase.row("messages", id)?.read_at ?? null;

type ThreadSummary = { unread_count: number; last_message: { content: string } | null };

describe("S16 — message visibility for the candidate", () => {
  beforeEach(seed);

  it("markRead by the candidate leaves the internal messages unread", async () => {
    const result = await runHandlers([markRead], { ...actor("cand-1"), params: { applicationId: "app-b" } });

    expect(result.status).toBe(200);
    expect(readAt("m1")).not.toBeNull();
    expect(readAt("m2")).toBeNull();
    expect(readAt("m3")).toBeNull();
  });

  it("markRead by a company member marks internal and external messages as read", async () => {
    const result = await runHandlers([markRead], { ...actor("hr-b", "inst-b"), params: { applicationId: "app-b" } });

    expect(result.status).toBe(200);
    expect(readAt("m1")).toBeNull();
    expect(readAt("m2")).not.toBeNull();
    expect(readAt("m3")).not.toBeNull();
  });

  it("the candidate's thread list neither previews nor counts internal messages", async () => {
    const result = await runHandlers([listThreads], actor("cand-1"));

    expect(result.status).toBe(200);
    const [thread] = (result.body as { data: ThreadSummary[] }).data;
    expect(thread.last_message?.content).toBe("Oui, jeudi me va.");
    expect(thread.unread_count).toBe(1);
    expect(JSON.stringify(result.body)).not.toContain(INTERNAL_NOTE);
  });

  it("a company member's thread list includes internal messages", async () => {
    const result = await runHandlers([listThreads], actor("hr-b", "inst-b"));

    expect(result.status).toBe(200);
    const [thread] = (result.body as { data: ThreadSummary[] }).data;
    expect(thread.last_message?.content).toBe(INTERNAL_NOTE);
    expect(thread.unread_count).toBe(2);
  });

  it("getMessages returns only external messages to the candidate", async () => {
    const result = await runHandlers([getMessages], { ...actor("cand-1"), params: { applicationId: "app-b" } });

    expect(result.status).toBe(200);
    expect((result.body as { data: Row[] }).data.map((message) => message.id)).toEqual(["m1", "m2"]);
  });
});
