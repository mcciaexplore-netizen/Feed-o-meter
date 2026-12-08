import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

const isMock = process.env.NEXT_PUBLIC_USE_MOCK === "true";

/** The front page: like mcciapune.com, a white bar with the official logo over a blue band, with pill-shaped buttons. */
export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col bg-white">
      <header className="flex items-center justify-between gap-4 bg-white px-6 py-3 shadow-(--shadow-card)">
        <Logo />
        <Link
          href="/admin"
          className="inline-flex h-10 items-center rounded-full bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600"
        >
          Admin sign in
        </Link>
      </header>
      <section className="flex flex-1 items-center bg-linear-to-br from-navy-900 via-navy-800 to-brand-500 text-white">
        <div className="mx-auto w-full max-w-3xl px-6 py-20">
          <p className="font-heading text-sm font-semibold tracking-[0.2em] text-green-300 uppercase">
            Capacity Building Programs
          </p>
          <h1 className="mt-3 text-4xl leading-tight font-bold sm:text-5xl">
            Feedback, polls and quizzes that know who answered.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-navy-100">
            Participants open their personal WhatsApp link and answer on their phone. Every response is tied to a
            registered participant.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/join"
              className="inline-flex h-12 items-center rounded-full bg-white px-7 font-semibold text-navy-900 hover:bg-navy-50"
            >
              Join with a code
            </Link>
            <Link
              href="/admin"
              className="inline-flex h-12 items-center rounded-full px-7 font-semibold text-white ring-1 ring-white/60 ring-inset hover:bg-white/10"
            >
              Admin sign in
            </Link>
            {isMock && (
              <Link
                href="/dev"
                className="inline-flex h-12 items-center rounded-full px-7 font-semibold text-green-300 hover:bg-white/10"
              >
                Dev tools
              </Link>
            )}
          </div>
        </div>
      </section>
      <footer className="bg-white px-6 py-4 text-center text-sm text-ink-600">
        Mahratta Chamber of Commerce, Industries &amp; Agriculture, Pune
      </footer>
    </main>
  );
}
