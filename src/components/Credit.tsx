export function Credit({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-zinc-500 ${className}`}>
      Development By <span className="font-medium text-zinc-300">Limon</span> ( Mr. CodeOrbit )
    </p>
  );
}
