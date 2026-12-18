import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { getUser } from "@/lib/session";

const ERRORS: Record<string, string> = {
  state: "The sign-in request could not be verified. Please try again.",
  denied: "GitHub did not approve the sign-in.",
  failed: "Sign-in failed. Please try again.",
};

const FEATURES = [
  ["Import from GitHub", "Pick a repo. OneStack reads it and works out which services it needs."],
  ["One-tap or manual", "Create the database with one tap, or paste your own values. Both end up in the same encrypted vault."],
  ["Secrets stay on the server", "Keys are encrypted at rest and only decrypted at deploy time. The browser sees masked hints, never values."],
  ["Change anything, any time", "Edit, rotate or delete a variable per environment and redeploy without leaving the page."],
] as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getUser()) redirect("/dashboard");
  const { error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col px-6 py-10">
      <header>
        <Logo />
      </header>

      <section className="flex flex-1 flex-col justify-center py-16">
        <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Your whole backend, <span className="bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">one dashboard.</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg text-zinc-400">
          Database, API keys, secrets and deploys in a single place. Select a repository and go live.
        </p>

        {error && ERRORS[error] && (
          <p role="alert" className="mt-6 max-w-md rounded-lg border border-red-900 bg-red-950/50 px-4 py-3 text-sm text-red-300">
            {ERRORS[error]}
          </p>
        )}

        <div className="mt-8">
          <a
            href="/api/auth/github"
            className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-zinc-900 hover:bg-zinc-200"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.77.11 3.06.74.81 1.18 1.84 1.18 3.1 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
            Continue with GitHub
          </a>
        </div>

        <ul className="mt-16 grid gap-4 sm:grid-cols-2">
          {FEATURES.map(([title, text]) => (
            <li key={title} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
              <h2 className="font-medium">{title}</h2>
              <p className="mt-1.5 text-sm text-zinc-400">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
