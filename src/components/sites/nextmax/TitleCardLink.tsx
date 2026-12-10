import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { getMediaItem } from '@/data/catalog';
import { titlePath } from '@/lib/slug';
import type { MediaItem } from '@/types/nextmax';

type Props = Omit<ComponentProps<'a'>, 'href'> & {
  item: Pick<MediaItem, 'type' | 'id'> & { title?: string };
  children?: ReactNode;
};

/**
 * A card is a real link, always. Middle-click, ⌘/Ctrl-click, "copy link",
 * keyboard activation and crawlers all get the canonical detail-page URL
 * instead of a click-only handler.
 */
export function TitleCardLink({ item, children, ...props }: Props) {
  const title = item.title ?? getMediaItem(item.type, item.id)?.title ?? '';
  return (
    <Link href={titlePath(item.type, item.id, title)} {...props}>
      {children}
    </Link>
  );
}
