export function LoadError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 text-sm text-rose-300">
      Could not load this data: {message}
    </div>
  );
}
