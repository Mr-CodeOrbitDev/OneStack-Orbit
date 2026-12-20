import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import { Credit } from "@/components/Credit";
import { Logo } from "@/components/Logo";
import { getUser } from "@/lib/session";

const ERRORS: Record<string, string> = {
  state: "The sign-in request could not be verified. Please try again.",
  denied: "GitHub did not approve the sign-in.",
  failed: "Sign-in failed. Please try again.",
};

/** Animation delay helper: <div style={delay(0.5)}> */
const delay = (seconds: number) => ({ "--d": `${seconds}s` }) as CSSProperties;

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getUser()) redirect("/dashboard");
  const { error } = await searchParams;

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-between overflow-hidden px-6 py-8">
      {/* background: soft grid + drifting colour orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
        }}
      />
      <div aria-hidden="true" className="orb -left-24 top-10 h-72 w-72 bg-indigo-600" style={delay(0)} />
      <div aria-hidden="true" className="orb -right-20 top-1/3 h-72 w-72 bg-cyan-500" style={delay(-5)} />
      <div aria-hidden="true" className="orb bottom-0 left-1/4 h-64 w-64 bg-violet-600" style={delay(-9)} />

      <div aria-hidden="true" />

      <section className="relative z-10 flex flex-col items-center text-center">
        <div className="relative mb-8 flex h-28 w-28 items-center justify-center">
          <span className="anim-ring absolute inset-0 rounded-full border border-indigo-400/50" style={delay(0.9)} />
          <span className="anim-ring absolute inset-0 rounded-full border border-cyan-400/50" style={delay(2.1)} />
          <div className="anim-pop" style={delay(0.1)}>
            <div className="anim-float">
              <Logo size={88} wordmark={false} />
            </div>
          </div>
        </div>

        <p className="anim-fade-up text-sm font-medium uppercase tracking-[0.35em] text-zinc-400" style={delay(0.6)}>
          Welcome To
        </p>
        <h1 className="anim-fade-up mt-2 text-6xl font-extrabold tracking-tight sm:text-7xl" style={delay(0.85)}>
          <span className="text-shimmer">OneStack</span>
        </h1>
        <p className="anim-fade-up mt-5 max-w-xs text-lg text-zinc-300 sm:max-w-md" style={delay(1.2)}>
          Enjoy your whole backend in one dashboard
        </p>

        {error && ERRORS[error] && (
          <p
            role="alert"
            className="mt-6 max-w-sm rounded-lg border border-red-900 bg-red-950/60 px-4 py-3 text-sm text-red-300"
          >
            {ERRORS[error]}
          </p>
        )}

        <a
          href="/api/auth/github"
          className="anim-fade-up mt-9 inline-flex items-center gap-2.5 rounded-full bg-white px-7 py-3 text-sm font-semibold text-zinc-900 shadow-lg shadow-indigo-500/20 transition-colors hover:bg-zinc-100"
          style={delay(1.6)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.77.11 3.06.74.81 1.18 1.84 1.18 3.1 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
          </svg>
          Continue with GitHub
        </a>
      </section>

      <footer className="anim-fade-up relative z-10 pt-10" style={delay(2.0)}>
        <Credit />
      </footer>
    </main>
  );
}
