export function LoadError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="p-4 bg-rose-50 text-rose-800 rounded-lg text-sm border border-rose-200">
      {message}
    </div>
  );
}
