import { z } from "zod";
import { named } from "./common";

/**
 * Every error code the API can return, with its HTTP status and default message.
 * The default messages are written for end users (participants read some of them on their phone).
 */
export const ERROR_CODES = {
  // generic
  VALIDATION_ERROR: { status: 400, message: "Some of the information sent is not valid." },
  UNAUTHORIZED: { status: 401, message: "Please sign in again." },
  FORBIDDEN: { status: 403, message: "You do not have permission to do this." },
  NOT_FOUND: { status: 404, message: "We could not find what you were looking for." },
  CONFLICT: { status: 409, message: "This was changed by someone else. Please refresh and try again." },
  RATE_LIMITED: { status: 429, message: "Too many attempts. Please wait a minute and try again." },
  INTERNAL_ERROR: { status: 500, message: "Something went wrong on our side. Please try again." },
  NOT_IMPLEMENTED: { status: 501, message: "This feature is not available yet." },

  // admin auth
  INVALID_CREDENTIALS: { status: 401, message: "Email or password is incorrect." },
  ACCOUNT_DISABLED: { status: 403, message: "This account has been disabled." },
  PORTAL_KEY_INVALID: { status: 401, message: "The registration portal API key is missing or wrong." },

  // participant token
  TOKEN_MISSING: { status: 401, message: "This link is incomplete." },
  TOKEN_INVALID: { status: 401, message: "This link is not valid." },
  TOKEN_EXPIRED: { status: 401, message: "This link has expired." },
  TOKEN_REVOKED: { status: 401, message: "This link is no longer active. A new link may have been sent to you." },
  NOT_IN_PROGRAM: { status: 403, message: "This session belongs to a different program." },

  // join code
  JOIN_CODE_INVALID: { status: 404, message: "No open session uses this code. Please check the code." },
  MOBILE_INVALID: { status: 400, message: "Please enter a valid 10 digit mobile number." },
  MOBILE_NOT_REGISTERED: {
    status: 403,
    message: "This mobile number is not registered for this program. Please contact the MCCIA team.",
  },

  // session state
  SESSION_NOT_LIVE: { status: 409, message: "This session has not started yet." },
  SESSION_NOT_OPEN_YET: { status: 409, message: "This session opens later." },
  SESSION_CLOSED: { status: 409, message: "This session has ended." },
  SESSION_ALREADY_LIVE: { status: 409, message: "This session is already live." },

  // responses
  SLIDE_NOT_FOUND: { status: 404, message: "This question is not part of the session." },
  SLIDE_NOT_ACTIVE: { status: 409, message: "The presenter has moved to another slide." },
  SLIDE_NOT_INTERACTIVE: { status: 400, message: "This slide does not take answers." },
  VOTING_LOCKED: { status: 409, message: "Voting is closed for this question." },
  ANSWER_LOCKED: { status: 409, message: "Your answer has already been saved and cannot be changed." },
  INVALID_ANSWER: { status: 400, message: "This answer is not valid for this question." },
  QUIZ_NOT_STARTED: { status: 409, message: "Wait for the presenter to start this question." },
  QUIZ_TIME_UP: { status: 409, message: "Time is up for this question." },
  QNA_LIMIT_REACHED: { status: 409, message: "You have reached the question limit for this slide." },

  // decks and slides
  TEMPLATE_READ_ONLY: { status: 409, message: "Templates in use cannot be changed this way. Duplicate it first." },
  DECK_HAS_SESSIONS: { status: 409, message: "This deck is used by a session and cannot be deleted." },
  UPLOAD_TOO_LARGE: { status: 413, message: "The file is too large. The limit is 5 MB." },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: "Only JPG, PNG, WEBP, GIF and SVG images can be uploaded." },

  // events from the MCCIA website
  EVENTS_NOT_CONFIGURED: { status: 503, message: "The address of the MCCIA events system has not been set yet." },
  EVENTS_API_FAILED: {
    status: 502,
    message: "The MCCIA events system did not answer correctly. Please try again later.",
  },
} as const satisfies Record<string, { status: number; message: string }>;

export type ErrorCode = keyof typeof ERROR_CODES;
export const ERROR_CODE_LIST = Object.keys(ERROR_CODES) as ErrorCode[];

export const ErrorCodeSchema = named("ErrorCode", z.enum(ERROR_CODE_LIST as [ErrorCode, ...ErrorCode[]]));

export const ApiErrorBody = named(
  "ApiError",
  z.object({
    error: z.object({
      code: ErrorCodeSchema,
      message: z.string(),
      details: z
        .object({
          fields: z
            .array(z.object({ path: z.string(), message: z.string() }))
            .optional()
            .meta({ description: "Present for VALIDATION_ERROR" }),
          retry_after_sec: z.number().int().optional().meta({ description: "Present for RATE_LIMITED" }),
        })
        .optional(),
    }),
  }),
  "Error format used by every endpoint.",
);
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;
