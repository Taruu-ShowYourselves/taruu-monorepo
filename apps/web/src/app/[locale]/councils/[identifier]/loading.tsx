import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Lede } from '@/components/press/bento/type';
import styles from './page.module.css';

/**
 * The route's first paint while the segment loads: the opening's shape in
 * the kit, with the words a reader hears. A loading file receives no params,
 * so it prints the default (Hebrew) edition.
 */
export default function CouncilLoading() {
  return (
    <BentoMain page="council">
      <Sheet composition="split" height="opening" label="טוען נתוני מועצה">
        <Tile area="slab" kind="media" mark={1} />
        <Tile area="a" kind="paper" mark={2}>
          <div className={styles.skeleton} role="status" aria-busy="true" aria-label="טוען נתוני מועצה">
            <Lede>טוענים את תמונת המועצה…</Lede>
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonLine} />
          </div>
        </Tile>
        <Tile area="text" kind="paper" mark={3}>
          <span className={styles.skeletonBlock} aria-hidden />
        </Tile>
        <Tile area="b" kind="paper" mark={4}>
          <span className={styles.skeletonBlock} aria-hidden />
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
