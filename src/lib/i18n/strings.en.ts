/**
 * Every participant-facing string. Add Hindi / Marathi by creating strings.hi.ts / strings.mr.ts
 * with the same keys (TypeScript will flag any missing key).
 * Placeholders: {name}
 */
export const en = {
  "app.name": "MCCIA Pulse",

  // participant home
  "home.greeting": "Hi {name}",
  "home.openSessions": "Open now",
  "home.otherSessions": "Earlier sessions",
  "home.noSessions": "Nothing is open right now. When your trainer starts a session, it will appear here.",
  "home.notYou": "Not you?",
  "home.notYouTitle": "Is this not your link?",
  "home.notYouBody":
    "We will tell the MCCIA team that this link reached the wrong person. You can then join with the session code instead.",
  "home.notYouConfirm": "Report and use a code",
  "home.notYouDone": "Thank you. The MCCIA team has been told.",
  "home.completed": "Done",
  "home.points": "{points} points",
  "home.open": "Open",

  // link errors
  "link.invalidTitle": "This link does not work",
  "link.invalidBody":
    "The link may be incomplete, expired or replaced by a newer one. You can still join with the 6-digit code shown on the screen.",
  "link.expiredTitle": "This link has expired",
  "link.revokedTitle": "This link is no longer active",
  "link.useCode": "Join with a code",

  // session states
  "session.waitingTitle": "Almost there",
  "session.waitingBody": "This session has not started yet. Keep this page open; it will start on its own.",
  "session.opensAt": "Opens at {time}",
  "session.endedTitle": "This session has ended. Thank you.",
  "session.yourScore": "Your score: {points} points",
  "session.lookAtScreen": "Look at the screen",

  // join
  "join.title": "Join a session",
  "join.code": "6-digit code",
  "join.codeHint": "Shown at the top of the screen",
  "join.mobile": "Mobile number",
  "join.mobileHint": "The number you registered with",
  "join.name": "Your name",
  "join.submit": "Join",
  "join.joining": "Joining...",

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

  // quiz
  "quiz.getReady": "Get ready",
  "quiz.timeLeft": "{seconds}s",
  "quiz.correct": "Correct!",
  "quiz.wrong": "Not quite",
  "quiz.timeUp": "Time is up",
  "quiz.points": "+{points} points",
  "quiz.rank": "You are #{rank} of {total}",
  "quiz.waitingForOthers": "Answer locked in. Waiting for the timer.",

  // live session (phone)
  "live.youreIn": "You're in, {name}!",
  "live.watchScreen": "Watch the screen. Questions will appear here.",
  "live.waitingNext": "Waiting for the next question…",
  "live.notFound": "We could not find this session.",
  "live.notInProgram": "This session is for a different program. Please use the link sent for it.",
  "live.selfPacedSoon": "This feedback form opens on your phone in the next update of the app.",
  "live.quizSoon": "Quiz questions are answered on the big screen for now.",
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

  // generic
  "error.generic": "Something went wrong. Please try again.",
  "error.offline": "You are offline. We will keep trying.",
  "action.retry": "Try again",
} as const;

export type StringKey = keyof typeof en;
export type Strings = Record<StringKey, string>;
