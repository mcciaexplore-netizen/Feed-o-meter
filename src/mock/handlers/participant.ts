import { cleanMobile } from "@/lib/rules/mobile";
import { firstName, nameMatch, normaliseText, pickByName } from "@/lib/rules/text";
import type { EndpointId } from "@/lib/contract/endpoints";
import { isQuizType } from "@/lib/schemas";
import type { ParticipantRow, ProgramParticipantRow } from "../db";
import { MockError, rateLimit, rateLimitCheck, rateLimitFail } from "../http";
import { audit, newAccessToken, nowIso, tokenExpiry, uuid } from "../util";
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
    // rate limits are applied by limitedJoin() below: only failed attempts count

    const session = d.sessions.find((s) => s.join_code === join_code && s.status !== "closed");
    if (!session) throw new MockError("JOIN_CODE_INVALID");
    const mobile = cleanMobile(rawMobile);
    if (!mobile) throw new MockError("MOBILE_INVALID");
    const program = d.programs.find((p) => p.id === session.program_id)!;
    const typedName = name.trim();
    const ts = nowIso();
    const ua = req.headers.get("user-agent");

    // Active enrolments in this program whose person has this mobile number (BACKEND-RULES §3)
    const candidates = d.program_participants
      .filter((x) => x.program_id === program.id && !x.token_revoked_at && !x.linked_into_id)
      .map((pp) => ({ pp, person: d.participants.find((p) => p.id === pp.participant_id)! }))
      .filter((c) => c.person.mobile === mobile);
    const registered = candidates.filter((c) => c.pp.enrolment_source === "registration");
    const pool = registered.length ? registered : candidates;

    let chosen: { pp: ProgramParticipantRow; person: ParticipantRow } | null = null;
    let matchMethod: "mobile" | "mobile_and_name" | "walk_in" | "needs_review";
    if (pool.length === 1) {
      chosen = pool[0]!;
      matchMethod = "mobile";
    } else if (pool.length > 1) {
      chosen = pickByName(typedName, pool, (c) => c.person.full_name);
      matchMethod = chosen ? "mobile_and_name" : "needs_review";
    } else {
      if (!session.allow_walkins) throw new MockError("MOBILE_NOT_REGISTERED");
      matchMethod = "walk_in";
    }

    if (!chosen) {
      // The same walk-in coming back (same number, same typed name) keeps their earlier walk-in enrolment.
      const earlierWalkin = pickByName(
        typedName,
        candidates.filter((c) => c.pp.enrolment_source === "walk_in"),
        (c) => c.person.full_name,
      );
      if (earlierWalkin && nameMatch(typedName, earlierWalkin.person.full_name) === "exact") chosen = earlierWalkin;
    }
    if (!chosen) {
      // Walk-in: either an unknown number (walk-ins allowed), or a shared number the typed name did not settle.
      // A flagged walk-in is created even when walk-ins are off, because the number IS registered for this program.
      // Reuse a person from another program only if the number and the name both point to them.
      const others = d.participants.filter((p) => p.mobile === mobile && !pool.some((c) => c.person.id === p.id));
      let person = matchMethod === "walk_in" ? pickByName(typedName, others, (p) => p.full_name) : null;
      if (!person) {
        person = {
          id: uuid(),
          external_participant_id: null,
          full_name: typedName,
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
      const pp: ProgramParticipantRow = {
        id: uuid(),
        program_id: program.id,
        participant_id: person.id,
        external_registration_id: null,
        enrolment_source: "walk_in",
        access_token: newAccessToken(),
        token_expires_at: tokenExpiry(program.end_date),
        token_revoked_at: null,
        link_sent_at: null,
        first_opened_at: null,
        wrong_person_reported_at: null,
        join_code_used_at: null,
        needs_review: matchMethod === "needs_review",
        review_reason: matchMethod === "needs_review" ? "shared_mobile_unclear" : null,
        linked_into_id: null,
        linked_at: null,
        linked_by: null,
        created_at: ts,
      };
      d.program_participants.push(pp);
      chosen = { pp, person };
    }

    const { pp, person } = chosen;
    pp.join_code_used_at = ts;
    const token = newAccessToken();
    d.join_tokens.push({
      id: uuid(),
      token,
      program_participant_id: pp.id,
      session_id: session.id,
      name_entered: typedName,
      mobile_entered: rawMobile,
      match_method: matchMethod,
      ip,
      user_agent: ua,
      expires_at: pp.token_expires_at ?? tokenExpiry(program.end_date),
      revoked_at: null,
      created_at: ts,
    });
    // One participation row per person per session, whichever token they use.
    const part = d.session_participations.find((sp) => sp.session_id === session.id && sp.participant_id === person.id);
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
        user_agent: ua,
      });
    const isWalkin = pp.enrolment_source === "walk_in";
    audit(d, {
      actor_type: "participant",
      actor_id: person.id,
      action:
        matchMethod === "needs_review"
          ? "participant.join_needs_review"
          : isWalkin
            ? "participant.walkin_join"
            : "participant.join_code",
      entity_type: "session",
      entity_id: session.id,
      details: {
        name_entered: typedName,
        match_method: matchMethod,
        ip,
        name_matches: normaliseText(typedName) === normaliseText(person.full_name),
        mobile_shared_by: pool.length,
      },
    });
    // Never reveal registered names here: a walk-in gets back the first name THEY typed.
    return {
      token,
      session_id: session.id,
      first_name: firstName(isWalkin ? typedName : person.full_name),
      is_walkin: isWalkin,
    };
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

/**
 * Rate limits for POST /join. Only FAILED attempts count (unknown code, invalid number, number not registered): that is
 * what someone guessing numbers produces. People joining successfully do not use up the allowance, because a training
 * hall shares one Wi-Fi address and a company often shares one office number among many colleagues.
 *   failed attempts:  5 per join code + mobile per 15 minutes, 30 per IP per 15 minutes
 *   successful joins: 300 per IP per 10 minutes (only stops a flood)
 */
const FAILS = new Set(["JOIN_CODE_INVALID", "MOBILE_INVALID", "MOBILE_NOT_REGISTERED"]);
const joinCore = participantHandlers.join!;
participantHandlers.join = (c) => {
  const { join_code, mobile } = c.body as { join_code: string; mobile: string };
  const numberKey = `join:fail:${join_code}:${mobile.replace(/\D/g, "")}`;
  const ipKey = `join:fail:ip:${c.ip}`;
  const wait =
    rateLimitCheck(numberKey, 5, 15 * 60_000) ??
    rateLimitCheck(ipKey, 30, 15 * 60_000) ??
    rateLimit(`join:ok:ip:${c.ip}`, 300, 10 * 60_000);
  if (wait) throw new MockError("RATE_LIMITED", undefined, { retry_after_sec: wait });
  try {
    return joinCore(c);
  } catch (e) {
    if (e instanceof MockError && FAILS.has(e.code)) {
      rateLimitFail(numberKey, 15 * 60_000);
      rateLimitFail(ipKey, 15 * 60_000);
    }
    throw e;
  }
};
