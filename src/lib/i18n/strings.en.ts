/**
 * Every participant-facing string. Add Hindi / Marathi by creating strings.hi.ts / strings.mr.ts
 * with the same keys (TypeScript will flag any missing key).
 * Placeholders: {name}
 */
import { APP_NAME } from "@/lib/brand";

export const en = {
  "app.name": APP_NAME,

  // participant home
  "home.opening": "Opening your questions…",
  "home.greeting": "Hi {name}",
  "home.openSessions": "Open now",
  "home.otherSessions": "Earlier sessions",
  "home.noSessions": "Nothing is open right now. When your trainer starts a session, it will appear here.",
  "home.notYou": "Not you?",
  "home.notYouTitle": "Is this not your link?",
  "home.notYouBody":
    "We will tell the MCCIA team that this link reached the wrong person. Please wait for your own link, or ask the team for it.",
  "home.notYouConfirm": "Report this link",
  "home.notYouDone": "Thank you. The MCCIA team has been told.",
  "home.completed": "Done",
  "home.points": "{points} points",
  "home.open": "Open",

  // link errors
  "link.invalidTitle": "This link does not work",
  "link.invalidBody":
    "The link may be incomplete, expired or replaced by a newer one. Please open the latest link you were sent, or ask the MCCIA team for a new one.",
  "link.expiredTitle": "This link has expired",
  "link.revokedTitle": "This link is no longer active",

  // session states
  "session.waitingTitle": "Almost there",
  "session.waitingBody": "This session has not started yet. Keep this page open; it will start on its own.",
  "session.opensAt": "Opens at {time}",
  "session.endedTitle": "This session has ended. Thank you.",
  "session.yourScore": "Your score: {points} points",
  "session.lookAtScreen": "Look at the screen",

  // /join: no form, participants use their personal link
  "join.useLinkTitle": "Please open your personal link",
  "join.useLinkBody":
    "Every participant gets their own link on WhatsApp or by email. Open that link to take part. If you cannot find it, please ask the MCCIA team.",

  // answering
  "answer.submit": "Submit",
  "answer.saved": "Saved",
  "answer.notSent": "Not sent yet, retrying",
  "answer.change": "Change answer",
  "answer.required": "Please answer this question to continue.",
  "nav.back": "Back",
  "nav.next": "Next",
  "nav.progress": "{current} of {total}",
  "nav.submitFeedback": "Submit feedback",
  "thanks.title": "Thank you for your feedback!",
  "thanks.body": "Your answers have been saved.",
  "self.saving": "Saving…",
  "self.problem": "Check this answer",
  "self.pendingSend": "Not sent yet. We will keep trying until it goes through.",
  "self.waitingConnection":
    "Your answers are waiting to be sent. Stay on this page until you are back online, then tap Submit feedback again.",
  "self.nothing": "There is nothing to answer in this session.",
  "self.watchVideo": "Watch the video",
  "self.lookAtScreenOnly": "This part is shown on the big screen.",

  // quiz
  "quiz.getReady": "Get ready",
  "quiz.timeLeft": "{seconds}s",
  "quiz.correct": "Correct!",
  "quiz.wrong": "Not quite",
  "quiz.timeUp": "Time is up",
  "quiz.points": "+{points} points",
  "quiz.rank": "You are #{rank} of {total}",
  "quiz.waitingForOthers": "Answer locked in. Waiting for the timer.",
  "quiz.getReadyBody": "The question starts in a moment. Watch the screen.",
  "quiz.chooseAll": "Choose all the correct answers",
  "quiz.lockIn": "Lock in my answer",
  "quiz.typeHint": "Type your answer",
  "quiz.locked": "Answer locked in",
  "quiz.noAnswer": "You did not answer this one",
  "quiz.rightAnswer": "The right answer",
  "quiz.rightAnswers": "The right answers",
  "quiz.total": "{points} points so far",
  "quiz.tooLate": "Too late: the time was up.",
  "quiz.retrying": "No connection. Trying again…",
  "quiz.leaderboard": "Leaderboard",
  "quiz.yourPoints": "Your points",
  "quiz.you": "you",
  "quiz.noPointsYet": "No points yet",

  // live session (phone)
  "live.youreIn": "You're in, {name}!",
  "live.watchScreen": "Watch the screen. Questions will appear here.",
  "live.waitingNext": "Waiting for the next question…",
  "live.notFound": "We could not find this session.",
  "live.notInProgram": "This session is for a different program. Please use the link sent for it.",
  "live.backHome": "See my sessions",
  "answer.locked": "Voting is closed for this question.",
  "answer.yours": "Your answer",
  "answer.keep": "Keep my answer",
  "answer.thanks": "Thanks! Your answer is saved.",
  "answer.sending": "Sending…",
  "answer.chooseOne": "Choose one",
  "answer.chooseMany": "Choose all that apply",
  "answer.chooseUpTo": "Choose up to {n}",
  "answer.results": "What everyone said",
  "answer.resultsHidden": "Results will show on the screen.",
  "answer.pendingApproval": "Your answer will show on the screen once it is approved.",
  "wc.placeholder": "Word {n}",
  "wc.hint": "Up to {words} word(s) per entry",
  "wc.tooLong": "Use up to {words} word(s)",
  "open.placeholder": "Type your answer",
  "open.left": "{n} characters left",
  "scale.rateAll": "Rate each statement",
  "rank.hint": "Put them in order. 1 is the top.",
  "rank.up": "Move {item} up",
  "rank.down": "Move {item} down",
  "points.left": "{n} points left",
  "points.over": "{n} points too many",
  "points.done": "All 100 points used",
  "grid.across": "{label} (left to right)",
  "grid.up": "{label} (bottom to top)",
  "guess.label": "Your guess ({min} to {max})",
  "form.required": "Required",
  "form.choose": "Choose…",
  "form.badEmail": "Enter a valid email address",
  "qna.ask": "Ask a question",
  "qna.placeholder": "Type your question",
  "qna.send": "Send question",
  "qna.sent": "Question sent",
  "qna.empty": "No questions yet. Be the first!",
  "qna.upvote": "Upvote",
  "qna.upvoted": "Upvoted",
  "qna.pending": "Waiting for approval",
  "qna.mine": "Your question",
  "qna.answered": "Answered",

  // emailed feedback link (Development Team integration)
  "feedback.checking": "Checking your link…",
  "feedback.completedTitle": "You have already submitted your feedback. Thank you for your response!",
  "feedback.invalidTitle": "This link is not valid",
  "feedback.invalidBody":
    "It may be incorrect or no longer active. Please use the link from your email, or contact MCCIA.",
  "feedback.expiredTitle": "This feedback link has expired",
  "feedback.expiredBody": "Please contact MCCIA if you would still like to share your feedback.",
  "feedback.incompleteTitle": "This link is incomplete",
  "feedback.incompleteBody": "Please open the full link from your email. It ends with ?token=…",
  "feedback.badRequestTitle": "We could not open this link",
  "feedback.badRequestBody": "Please check that you copied the whole link from your email.",
  "feedback.networkTitle": "Could not connect",
  "feedback.networkBody":
    "Please check your internet and try again. If it keeps happening, the feedback service may be busy: try again in a few minutes.",
  "feedback.errorTitle": "Something went wrong",
  "feedback.errorBody": "This is a problem on our side. Please try again in a moment.",
  "feedback.noFormTitle": "The feedback form is not ready yet",
  "feedback.noFormBody": "Please try again later, or contact MCCIA.",
  "feedback.thanks": "Thank you! Your feedback has been submitted successfully.",
  "feedback.thanksBody": "You can close this page now.",
  "feedback.answerOne": "Please answer at least one question before you submit.",
  "feedback.sending": "Sending your feedback…",
  "feedback.notSent": "Not sent yet. Your answers are kept on this phone. Trying again…",
  "feedback.stillNotSent": "Your feedback is still not sent. Check your internet, then press Submit feedback again.",
  "feedback.submitFailed":
    "We could not send your feedback. Your answers are kept: please press Submit feedback again.",
  "feedback.badSubmit": "Some answers could not be accepted. Please check them and press Submit feedback again.",
  "feedback.try": "Try again",

  // generic
  "error.generic": "Something went wrong. Please try again.",
  "error.offline": "You are offline. We will keep trying.",
  "action.retry": "Try again",
} as const;

export type StringKey = keyof typeof en;
export type Strings = Record<StringKey, string>;
