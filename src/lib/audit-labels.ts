// Safe to import from server and client code.
const LABELS: Record<string, string> = {
  "auth.login": "Signed in",
  "project.import": "Imported repository",
  "project.delete": "Removed project",
  "env.set": "Saved variable",
  "env.delete": "Deleted variable",
  "env.import": "Imported .env file",
  "env.generate": "Generated secret",
  "service.provision": "Set up service",
  "credentials.set": "Connected provider",
  "credentials.delete": "Disconnected provider",
  "deploy.trigger": "Started deployment",
  "assistant.ask": "Asked the assistant",
};

export const actionLabel = (action: string): string => LABELS[action] ?? action;
