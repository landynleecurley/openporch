import Image from 'next/image';
import icon from '@/app/icon.svg';
import { APP_NAME } from '@/lib/brand';
import logo from './openporch.svg';

/** Your own logo from Settings when there is one, otherwise OpenPorch's: the mark and name, or only the mark. */
export function Logo({ own, size, name = true }: { own: string | null; size: number; name?: boolean }) {
  // As wide as the picture's own shape makes it, up to the space there is.
  return (
    <Image src={own ?? (name ? logo : icon)} width={size} height={size} alt={APP_NAME} className="logo" style={{ height: size }} />
  );
}
