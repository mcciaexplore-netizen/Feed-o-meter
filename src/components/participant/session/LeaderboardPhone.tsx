import { getSettings, type ParticipantSlide, type ParticipantState } from "@/lib/schemas";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/** Leaderboard slide on the phone: my own points and rank first, then the top of the board (first name + last initial only). */
export function LeaderboardPhone({ state, slide }: { state: ParticipantState; slide: ParticipantSlide }) {
  const settings = getSettings("leaderboard", slide.settings);
  const board = state.results?.type === "leaderboard" ? state.results.leaderboard.entries.slice(0, 5) : [];
  const me = state.my_score;
  const title = slide.title || (settings.is_final ? "Final leaderboard" : t("quiz.leaderboard"));
  return (
    <article className="space-y-4 text-center">
      <h1 className="font-heading text-2xl font-bold text-navy-900">{title}</h1>
      <div className="rounded-3xl bg-navy-900 px-5 py-6 text-white">
        {me && me.rank !== null ? (
          <>
            <p className="font-heading text-6xl font-extrabold tabular-nums">#{me.rank}</p>
            <p className="mt-1 text-navy-100">{t("quiz.rank", { rank: me.rank, total: me.total_players })}</p>
          </>
        ) : (
          <p className="font-heading text-2xl font-bold">{t("quiz.noPointsYet")}</p>
        )}
        <p className="mt-3 text-lg">
          {t("quiz.yourPoints")}: <strong className="tabular-nums">{me?.points ?? 0}</strong>
        </p>
      </div>
      {board.length > 0 && (
        <ol className="space-y-2 text-left">
          {board.map((e) => {
            const mine = e.display_name === state.participant.display_name && e.points === (me?.points ?? -1);
            return (
              <li
                key={`${e.rank}-${e.display_name}`}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-4 py-3 shadow-(--shadow-card)",
                  mine ? "bg-brand-50 ring-2 ring-brand-500" : "bg-white",
                )}
              >
                <span className="w-7 font-heading text-lg font-bold text-navy-900">{e.rank}</span>
                <span className="flex-1 font-medium text-ink-900">
                  {e.display_name}
                  {mine && <span className="ml-2 text-sm text-green-800">({t("quiz.you")})</span>}
                </span>
                <span className="font-heading font-bold tabular-nums">{e.points}</span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="text-ink-600">{t("live.waitingNext")}</p>
    </article>
  );
}
