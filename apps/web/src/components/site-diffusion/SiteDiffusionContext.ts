'use client';

import { createContext, useContext } from 'react';

/**
 * Whether the whole site is being restyled (docs/SITE_DIFFUSION.md). Inner
 * renderers that share the diffusion service yield while it is: the site
 * frame already restyles their pixels, and one device serves both.
 */
export const SiteRestyleContext = createContext(false);

export const useSiteRestyling = (): boolean => useContext(SiteRestyleContext);

/**
 * Where surfaces that open over the page (dialogs, menus) portal to: a
 * container inside the captured site root, so they are restyled with the page
 * (R2a). Null without Site Diffusion - Radix then portals to `body` as usual.
 */
export const PortalContainerContext = createContext<HTMLElement | null>(null);

export const usePortalContainer = (): HTMLElement | null => useContext(PortalContainerContext);
