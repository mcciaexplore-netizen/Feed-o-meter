import { cleanMobile } from "@/lib/rules/mobile";
import { firstName, normaliseText } from "@/lib/rules/text";
import type { EndpointId } from "@/lib/contract/endpoints";
import { isQuizType } from "@/lib/schemas";
import type { ParticipantRow, ProgramParticipantRow } from "../db";
import { MockError, rateLimit } from "../http";
import { audit, newAccessToken, nowIso, uuid } from "../util";
import { isSessionOpen } from "../views";
import type { Handler } from "./admin";

export const participantHandlers: Partial<Record<EndpointId, Handler>> = {
  participantMe: ({ d, participant }) => {
    const { pp, source } = participant!;
    if (source === "whatsapp_link" && !pp.first_opened_at) pp.first_opened_at = nowIso();
    const person = d.participants.find((p) => p.id === pp.participant_id)!;
    const program = d.programs.find((p) => p.id === pp.program_id)!;
    const company = d.companies.find((c) => c.id === program.company_id);
    const sessions = d.sessions
      .filter((s) => s.program_id === program.id && s.status !== "draft")
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((s) => {
        const mine = d.responses.filter((r) => r.session_id === s.id && r.participant_id === person.id);
        const hasQuiz = d.slides.some((sl) => sl.deck_id === s.deck_id && isQuizType(sl.type));
        const part = d.session_participations.find((sp) => sp.session_id === s.id && sp.participant_id === person.id);
        return {
          id: s.id,
          title: s.title,
          pace_mode: s.pace_mode,
          status: s.status,
          opens_at: s.opens_at,
          closes_at: s.closes_at,
          is_open: isSessionOpen(s),
          completed: !!part?.completed_at,
          my_points: hasQuiz && mine.length ? mine.reduce((t, r) => t + (r.points_awarded ?? 0), 0) : null,
        };
      });
    return {
      participant: { id: person.id, full_name: person.full_name, first_name: firstName(person.full_name) },
      program: {
        id: program.id,
        title: program.title,
        company_name: company?.name ?? "",
        company_logo_url: company?.logo_url ?? null,
        show_client_logo: program.show_client_logo,
        start_date: program.start_date,
        end_date: program.end_date,
      },
      token_source: source,
      sessions,
    };
  },

  join: ({ d, body, ip, req }) => {
    const { join_code, mobile: rawMobile, name } = body as { join_code: string; mobile: string; name: string };
    const ipWait = rateLimit(`join:ip:${ip}`, 10, 60_000);
    if (ipWait) throw new MockError("RATE_LIMITED", undefined, { retry_after_sec: ipWait });
    const codeWait = rateLimit(`join:code:${join_code}:${rawMobile.replace(/\D/g, "")}`, 5, 15 * 60_000);
    if (codeWait) throw new MockError("RATE_LIMITED", undefined, { retry_after_sec: codeWait });

    const session = d.sessions.find((s) => s.join_code === join_code && s.status !== "closed");
    if (!session) throw new MockError("JOIN_CODE_INVALID");
    const mobile = cleanMobile(rawMobile);
    if (!mobile) throw new MockError("MOBILE_INVALID");
    const program = d.programs.find((p) => p.id === session.program_id)!;
    const ts = nowIso();

    const people = d.participants.filter((p) => p.mobile === mobile);
    let pp: ProgramParticipantRow | undefined = d.program_participants.find(
      (x) => x.program_id === program.id && !x.token_revoked_at && people.some((p) => p.id === x.participant_id),
    );
    let isWalkin = false;
    let person: ParticipantRow | undefined;
    if (pp) {
      person = d.participants.find((p) => p.id === pp!.participant_id)!;
      isWalkin = pp.enrolment_source === "walk_in";
    } else {
      if (!session.allow_walkins) throw new MockError("MOBILE_NOT_REGISTERED");
      person = people[0];
      if (!person) {
        person = {
          id: uuid(),
          external_registration_id: null,
          full_name: name.trim(),
          mobile,
          email: null,
          company_id: program.company_id,
          employee_code: null,
          department: null,
          designation: null,
          source: "walk_in",
          created_at: ts,
        };
        d.participants.push(person);
      }
      pp = {
        id: uuid(),
        program_id: program.id,
        participant_id: person.id,
        external_registration_id: null,
        enrolment_source: "walk_in",
        access_token: newAccessToken(),
        token_expires_at: new Date(new Date(`${program.end_date}T23:59:59+05:30`).getTime() + 30 * 864e5).toISOString(),
        token_revoked_at: null,
        link_sent_at: null,
        first_opened_at: null,
        wrong_person_reported_at: null,
        join_code_used_at: null,
        created_at: ts,
      };
      d.program_participants.push(pp);
      isWalkin = true;
    }

    pp.join_code_used_at = ts;
    const token = newAccessToken();
    d.join_tokens.push({
      id: uuid(),
      token,
      program_participant_id: pp.id,
      session_id: session.id,
      name_entered: name.trim(),
      mobile_entered: rawMobile,
      ip,
      user_agent: req.headers.get("user-agent"),
      expires_at: pp.token_expires_at ?? new Date(Date.now() + 30 * 864e5).toISOString(),
      revoked_at: null,
      created_at: ts,
    });
    const part = d.session_participations.find(
      (sp) => sp.session_id === session.id && sp.participant_id === person!.id,
    );
    if (part) part.join_code_used_at = ts;
    else
      d.session_participations.push({
        id: uuid(),
        session_id: session.id,
        participant_id: person.id,
        joined_at: ts,
        last_seen_at: ts,
        last_slide_id: null,
        completed_at: null,
        join_source: "join_code",
        join_code_used_at: ts,
        user_agent: req.headers.get("user-agent"),
      });
    audit(d, {
      actor_type: "participant",
      actor_id: person.id,
      action: isWalkin ? "participant.walkin_join" : "participant.join_code",
      entity_type: "session",
      entity_id: session.id,
      details: { name_entered: name.trim(), name_matches: normaliseText(name) === normaliseText(person.full_name), ip },
    });
    return { token, session_id: session.id, first_name: firstName(person.full_name), is_walkin: isWalkin };
  },

  reportWrongPerson: ({ d, participant, body }) => {
    const { pp } = participant!;
    pp.wrong_person_reported_at = nowIso();
    audit(d, {
      actor_type: "participant",
      actor_id: pp.participant_id,
      action: "participant.report_wrong_person",
      entity_type: "program_participant",
      entity_id: pp.id,
      details: { note: (body as { note?: string })?.note ?? null, token_source: participant!.source },
    });
    return { ok: true };
  },
};
