/**
 * Where the paper is found off the page: the intro's social marks, shared by
 * the readable site and the diffusion canvas. Locale-free: the addresses are
 * the same in either.
 */

export type SocialIcon = 'instagram' | 'facebook' | 'x';

export interface SocialMark {
  readonly href: string;
  readonly label: string;
  readonly icon: SocialIcon;
}

export const INTRO_SOCIALS: readonly SocialMark[] = [
  { href: 'https://instagram.com/taro.il', label: 'Instagram', icon: 'instagram' },
  { href: 'https://facebook.com/taro.il', label: 'Facebook', icon: 'facebook' },
  { href: 'https://twitter.com/taro_il', label: 'X', icon: 'x' },
];
