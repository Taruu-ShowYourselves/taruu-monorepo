import Image from 'next/image';
import Link from 'next/link';
import styles from './Chrome.module.css';

/** The app icon (public/logo.png), the favicon's own picture: its file and intrinsic size, in pixels. */
/** The brand's mark as an image: its file and its drawn size. */
export const LOGO = { src: '/logo.png', size: 300 } as const;

/**
 * The quiet chrome's mark (docs/HOME_VOTE_DESK.md §2): the app icon at the
 * control height, linking home. The bar and the footer print the same one.
 */
export function LogoMark({
  href,
  label,
  priority = false,
}: {
  readonly href: string;
  readonly label: string;
  readonly priority?: boolean;
}) {
  return (
    <Link href={href} className={styles.logoLink} aria-label={label}>
      <Image
        src={LOGO.src}
        width={LOGO.size}
        height={LOGO.size}
        sizes="2.75rem"
        alt=""
        priority={priority}
        className={styles.logoMark}
      />
    </Link>
  );
}
