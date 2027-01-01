import { useState } from 'react';

// Vite resolves these to hashed URLs. Only the URL strings enter the bundle.
const pulsePhotos = import.meta.glob<string>('../pulse-menu/*.jpg', {
  eager: true, query: '?url', import: 'default',
});

export function productPhoto(brand: string, item: { name: string; imageUrl: string | null }) {
  if (item.imageUrl || brand !== 'Pulse Coffee') return item.imageUrl;
  const key = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return pulsePhotos[`../pulse-menu/${key}.jpg`] ?? null;
}

/** A category illustration keeps menu rows aligned when the café has no product photo. */
export function MenuArt({ name, imageUrl, size = 'size-16 shrink-0 rounded-2xl sm:size-20' }: {
  name: string;
  imageUrl: string | null;
  size?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (imageUrl && imageUrl !== failed) {
    return <img alt="" loading="lazy" decoding="async" src={imageUrl} onError={() => setFailed(imageUrl)}
      className={size + ' bg-stone-100 object-cover'} />;
  }
  const iced = /iced|cold|juice|shake|lemonade|smoothie/i.test(name);
  const food = /cake|sandwich|salad|burger|bread|egg|croissant|dessert|toast|waffle|pastr|cookie|fries|brownie|breakfast/i.test(name);
  const dark = /espresso|americano|filter|black/i.test(name);
  return (
    <svg aria-hidden viewBox="0 0 80 80" className={size} fill="none" stroke="#25483e" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <rect width="80" height="80" fill={food ? '#f9e3ca' : iced ? '#dcece6' : dark ? '#e7e4d7' : '#f6e9d4'} stroke="none" />
      <ellipse cx="40" cy="61" rx="27" ry="4" fill="#264638" opacity=".13" stroke="none" />
      {food ? (
        <>
          <ellipse cx="40" cy="47" rx="29" ry="12" fill="#fffaf0" />
          <path d="M18 42Q24 21 42 25T62 42L52 46Q40 38 28 46Z" fill="#efa954" />
          <path d="M21 34L28 45L33 27L38 42L49 28L52 45" />
        </>
      ) : iced ? (
        <>
          <path d="M23 19H57L52 60H28Z" fill="#fffdf4" />
          <path d="M26 30H54L50 58H30Z" fill="#bf8357" stroke="none" />
          <path d="M40 34L48 10H57" />
          <path d="M29 27L38 30L35 39L27 36ZM43 38L51 34L53 42L45 46Z" fill="#ffe9cb" />
        </>
      ) : (
        <g transform={dark ? 'translate(7 9) scale(.82)' : undefined}>
          <path d="M55 31Q75 27 66 43Q62 49 51 48" strokeWidth="4" />
          <path d="M14 29Q17 59 36 58Q55 59 58 29Z" fill={dark ? '#fffdf0' : '#64947e'} />
          <ellipse cx="36" cy="29" rx="22" ry="7" fill="#fffdf0" />
          <ellipse cx="36" cy="30" rx="18" ry="5" fill={dark ? '#643720' : '#bd7142'} stroke="none" />
          <path d="M22 59H54M33 17Q29 14 34 10M41 17L43 13" />
          {!dark && <path d="M36 33Q22 26 36 29Q50 26 36 33" fill="#fff5d9" stroke="none" />}
        </g>
      )}
    </svg>
  );
}
