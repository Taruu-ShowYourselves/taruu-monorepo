'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { usePortalContainer } from '@/components/site-diffusion/SiteDiffusionContext';
import { cn } from '@/lib/cn';
import styles from './dialog.module.css';

/**
 * The press dialog (docs/SITE_BENTO_LIVE.md §7), shadcn's shape over Radix:
 * focus trapped, Escape and the overlay close it, the title names it. Its
 * portal mounts in the site's portal host (the stage, `BentoStage`), so the
 * sheet keeps the stage's tokens and prints as wireframe with it. Every part
 * forwards Radix's props, `asChild` and `forceMount` included, so a caller
 * can hand presence to motion.
 */
function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger(props: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ container, ...props }: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  const host = usePortalContainer();
  return <DialogPrimitive.Portal data-slot="dialog-portal" container={container ?? host} {...props} />;
}

function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay data-slot="dialog-overlay" className={cn(styles.overlay, className)} {...props} />
  );
}

function DialogContent({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Content data-slot="dialog-content" className={cn(styles.content, className)} {...props} />
  );
}

function DialogTitle(props: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" {...props} />;
}

function DialogDescription(props: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description data-slot="dialog-description" {...props} />;
}

function DialogClose(props: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
