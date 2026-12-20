export function Avatar({ login, url, size = 36 }: { login: string; url: string | null; size?: number }) {
  const style = { width: size, height: size };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={login} style={style} className="rounded-full border border-zinc-700 object-cover" />;
  }
  return (
    <span
      style={style}
      className="inline-flex items-center justify-center rounded-full bg-indigo-500/20 text-sm font-semibold uppercase text-indigo-300"
    >
      {login.slice(0, 1)}
    </span>
  );
}
