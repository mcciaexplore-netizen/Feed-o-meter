/** Mock-only developer endpoints, used by the /dev page. Not part of the API contract. */
import { clearRateLimits, lanAddresses, publicBaseUrl } from "../http";
import { DEMO_LINKS } from "../devteam";
import { SEED_ADMIN, SEED_PRESENTER } from "../seed";
import { db, resetStore } from "../store";

export interface DevInfo {
  seeded_at: string;
  lan_urls: string[];
  link_base_url: string;
  admin_logins: { email: string; password: string; role: string }[];
  programs: {
    id: string;
    title: string;
    company: string;
    sessions: { id: string; title: string; status: string; pace_mode: string; join_code: string }[];
    sample_links: { name: string; mobile: string; url: string; status: string }[];
  }[];
  invalid_link: string;
  portal_api_key: string;
  /** Test links for the emailed feedback flow (the Development Team API stand-in). */
  feedback_links: { label: string; scenario: string; event_id: number; participant_id: number; url: string }[];
}

export const devHandlers: Record<string, (req: Request) => unknown> = {
  "GET /_dev/info": (req): DevInfo => {
    const d = db();
    const url = new URL(req.url);
    const port = req.headers.get("host")?.split(":")[1] ?? url.port;
    const base = publicBaseUrl(req);
    return {
      seeded_at: d.seeded_at,
      lan_urls: lanAddresses().map((ip) => `http://${ip}${port ? `:${port}` : ""}`),
      link_base_url: base,
      admin_logins: [
        { ...SEED_ADMIN, role: "super_admin" },
        { ...SEED_PRESENTER, role: "presenter" },
      ],
      programs: d.programs.map((p) => ({
        id: p.id,
        title: p.title,
        company: d.companies.find((c) => c.id === p.company_id)?.name ?? "",
        sessions: d.sessions
          .filter((s) => s.program_id === p.id)
          .map((s) => ({ id: s.id, title: s.title, status: s.status, pace_mode: s.pace_mode, join_code: s.join_code })),
        sample_links: d.program_participants
          .filter((pp) => pp.program_id === p.id && pp.enrolment_source === "registration")
          .slice(0, 6)
          .map((pp) => {
            const person = d.participants.find((x) => x.id === pp.participant_id)!;
            return {
              name: person.full_name,
              mobile: person.mobile,
              url: `${base}/p/${pp.access_token}`,
              status: pp.token_revoked_at ? "revoked" : "active",
            };
          }),
      })),
      invalid_link: `${base}/p/this-link-is-not-valid`,
      portal_api_key: process.env.MOCK_PORTAL_API_KEY || "dev-portal-key",
      feedback_links: DEMO_LINKS.map((l) => ({
        label: l.label,
        scenario: l.scenario,
        event_id: l.event_id,
        participant_id: l.participant_id,
        url: `${base}/${l.event_id}/${l.participant_id}?token=${l.token}`,
      })),
    };
  },
  "POST /_dev/reset": () => {
    const d = resetStore();
    clearRateLimits();
    return { ok: true, seeded_at: d.seeded_at };
  },
};
