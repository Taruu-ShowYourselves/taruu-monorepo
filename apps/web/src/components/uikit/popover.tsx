'use client';

import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { usePortalContainer } from '@/components/site-diffusion/SiteDiffusionContext';
import { cn } from '@/lib/cn';
import styles from './popover.module.css';

/**
 * The press popover (docs/SITE_BENTO_LIVE.md §7), shadcn's shape over Radix:
 * a card laid beside what opened it, closed by Escape or a press outside.
 * It portals into the site's portal host (the stage), so it keeps the
 * stage's tokens and prints as wireframe with it.
 */
function Popover(props: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger(props: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverAnchor(props: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />;
}

function PopoverContent({
  className,
  sideOffset = 8,
  collisionPadding = 8,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  const host = usePortalContainer();
  return (
    <PopoverPrimitive.Portal container={host}>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(styles.content, className)}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

function PopoverClose(props: React.ComponentProps<typeof PopoverPrimitive.Close>) {
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />;
}

export { Popover, PopoverAnchor, PopoverClose, PopoverContent, PopoverTrigger };
