import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

const isMock = process.env.NEXT_PUBLIC_USE_MOCK === "true";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col bg-navy-900 text-white">
      <header className="px-6 py-5">
        <Logo tone="light" />
      </header>
      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 pb-20">
        <p className="font-heading text-sm font-semibold tracking-[0.2em] text-amber-400 uppercase">
          Capacity Building Programs
        </p>
        <h1 className="mt-3 text-4xl leading-tight font-bold sm:text-5xl">
          Feedback, polls and quizzes that know who answered.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-navy-200">
          Participants open their personal WhatsApp link and answer on their phone. Every response is tied to a
          registered participant.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/join"
            className="inline-flex h-12 items-center rounded-xl bg-amber-400 px-6 font-semibold text-navy-900 hover:bg-amber-300"
          >
            Join with a code
          </Link>
          <Link
            href="/admin"
            className="inline-flex h-12 items-center rounded-xl px-6 font-semibold text-white ring-1 ring-navy-500 ring-inset hover:bg-navy-800"
          >
            Admin sign in
          </Link>
          {isMock && (
            <Link
              href="/dev"
              className="inline-flex h-12 items-center rounded-xl px-6 font-semibold text-green-300 hover:bg-navy-800"
            >
              Dev tools
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}
