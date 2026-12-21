"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api, errorMessage } from "@/lib/client-api";
import { MAX_MESSAGES, MAX_MESSAGE_CHARS, type ChatMessage } from "@/lib/assistant";
import { Card, primaryButton } from "./ui";

export interface AssistantProject {
  id: string;
  name: string;
}

const GENERAL_PROMPTS = [
  "Suggest a clean mobile-first dashboard layout with Tailwind CSS.",
  "Write a reusable React + TypeScript data table component.",
  "Give me a checklist before my first production deploy.",
  "What is the difference between development, preview and production variables?",
];

const PROJECT_PROMPTS = [
  "Which required variables are still missing in production?",
  "Explain what each detected service needs from me.",
  "Why might my last deployment have failed?",
  "Give me a step-by-step plan to go live.",
];

/** Split a reply into plain text and ``` code blocks. Rendered as React text, never as HTML. */
function splitBlocks(text: string): { code: boolean; text: string }[] {
  return text
    .split("```")
    .map((part, i) => ({
      code: i % 2 === 1,
      text: i % 2 === 1 ? part.replace(/^[A-Za-z0-9_+-]*\n/, "").replace(/\n$/, "") : part.trim(),
    }))
    .filter((p) => p.text.trim() !== "");
}

function Bubble({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-indigo-500/20 px-4 py-2.5 text-sm text-indigo-50">
          {message.content}
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] space-y-2 break-words rounded-2xl rounded-bl-md border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-200">
        {splitBlocks(message.content).map((block, i) =>
          block.code ? (
            <pre key={i} className="overflow-x-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
              <code>{block.text}</code>
            </pre>
          ) : (
            <p key={i} className="whitespace-pre-wrap">
              {block.text}
            </p>
          ),
        )}
      </div>
    </div>
  );
}

export function AssistantChat({
  projects,
  initialProjectId,
  configured: initiallyConfigured,
}: {
  projects: AssistantProject[];
  initialProjectId: string | null;
  configured: boolean;
}) {
  const [projectId, setProjectId] = useState<string>(initialProjectId ?? "");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(initiallyConfigured);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  function changeProject(id: string) {
    // A different project means different context, so start a fresh conversation.
    setProjectId(id);
    setMessages([]);
    setError(null);
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy || !configured) return;
    const next: ChatMessage[] = [...messages, { role: "user", content: text.slice(0, MAX_MESSAGE_CHARS) }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ reply: string }>("/api/assistant", {
        method: "POST",
        body: { messages: next.slice(-MAX_MESSAGES), projectId: projectId || undefined },
      });
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (e) {
      if (e instanceof ApiError && e.code === "ai_not_configured") setConfigured(false);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const prompts = projectId ? PROJECT_PROMPTS : GENERAL_PROMPTS;

  return (
    <div className="flex flex-col gap-4">
      {!configured && (
        <Card className="border-amber-900/60 p-4 text-sm">
          <div className="font-medium text-amber-300">The assistant is not set up yet</div>
          <p className="mt-1 text-zinc-400">
            Add at least one free key to this app&apos;s server environment, then redeploy:{" "}
            <code className="rounded bg-zinc-800 px-1">GEMINI_API_KEY</code>,{" "}
            <code className="rounded bg-zinc-800 px-1">GROQ_API_KEY</code> or{" "}
            <code className="rounded bg-zinc-800 px-1">OPENROUTER_API_KEY</code>. With several keys, it switches to the next
            provider by itself when one is busy.
          </p>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="assistant-project" className="text-sm text-zinc-400">
          Project context
        </label>
        <select
          id="assistant-project"
          value={projectId}
          onChange={(e) => changeProject(e.target.value)}
          className="min-w-0 max-w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
        >
          <option value="">None (general questions)</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setError(null);
            }}
            className="ml-auto text-sm text-zinc-400 hover:text-zinc-200"
          >
            New chat
          </button>
        )}
      </div>
      {projectId && (
        <p className="-mt-2 text-xs text-zinc-500">
          The assistant sees this project&apos;s services, variable names and deployment status. It never sees variable values.
        </p>
      )}

      <Card className="flex min-h-[45vh] flex-col gap-3 p-4">
        {messages.length === 0 ? (
          <div className="m-auto w-full max-w-md text-center">
            <h2 className="font-medium">Ask anything about your setup</h2>
            <div className="mt-4 flex flex-col gap-2">
              {prompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={!configured || busy}
                  onClick={() => send(p)}
                  className="rounded-lg border border-zinc-800 px-3 py-2 text-left text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) => <Bubble key={i} message={m} />)
        )}
        {busy && <div className="text-sm text-zinc-500">Thinking…</div>}
        <div ref={endRef} />
      </Card>

      {error && (
        <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="flex items-end gap-2"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          maxLength={MAX_MESSAGE_CHARS}
          placeholder="Type your question…"
          aria-label="Your question"
          disabled={!configured}
          className="min-h-[2.75rem] flex-1 resize-none rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm placeholder:text-zinc-500 disabled:opacity-50"
        />
        <button type="submit" disabled={busy || !configured || input.trim() === ""} className={primaryButton}>
          Send
        </button>
      </form>
      <p className="text-xs text-zinc-500">Do not paste passwords or API keys here. Answers can be wrong, so double-check before you act.</p>
    </div>
  );
}
