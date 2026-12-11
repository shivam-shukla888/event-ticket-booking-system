export function Toast({
  message,
  type = 'error',
}: {
  message: string;
  type?: 'error' | 'success';
}) {
  if (!message) return null;

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`mb-4 rounded-xl px-4 py-3 text-sm ${
        type === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
      }`}
    >
      {message}
    </div>
  );
}
