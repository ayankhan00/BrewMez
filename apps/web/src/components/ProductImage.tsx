import { useOutletContext } from 'react-router-dom';
import { MenuArt, productPhoto } from './MenuArt';

/** Order snapshots carry a name. Catalog records can also provide their own image. */
export function ProductImage({
  name, imageUrl = null, size = 'size-12',
}: {
  name: string;
  imageUrl?: string | null;
  size?: string;
}) {
  const brand = useOutletContext<string>();
  return (
    <MenuArt name={name} imageUrl={productPhoto(brand, { name, imageUrl })}
      size={`${size} shrink-0 rounded-xl ring-1 ring-black/5`} />
  );
}
