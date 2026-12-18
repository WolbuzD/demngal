import { SCENES } from "@/lib/demo-data";

/** Picture prompt. Demo uses emoji scenes; the admin will upload real photos (imageUrl). */
export function Scene({ id, imageUrl, label }: { id?: string; imageUrl?: string; label: string }) {
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded photo from storage
    return <img src={imageUrl} alt={label} className="aspect-[4/3] w-full rounded-2xl object-cover" />;
  }
  const s = id ? SCENES[id] : undefined;
  if (!s) return null;
  return (
    <div className="scene" style={{ background: s.bg }} role="img" aria-label={label}>
      {s.items.map(([e, x, y, size], i) => (
        <span key={i} style={{ left: x + "%", top: y + "%", fontSize: `calc(${size}cqw * 0.36)` }}>
          {e}
        </span>
      ))}
    </div>
  );
}
