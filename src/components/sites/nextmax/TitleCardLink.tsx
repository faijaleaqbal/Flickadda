import type { ComponentProps } from 'react';
import type { MediaItem } from '@/types/nextmax';

type Props = Omit<ComponentProps<'a'>, 'href' | 'onClick'> & {
  item: Pick<MediaItem, 'type' | 'id'>;
  onOpen: () => void;
};

export function TitleCardLink({ item, onOpen, ...props }: Props) {
  return <a {...props} href={`/title/${item.type}/${item.id}`} onClick={(event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen();
  }} />;
}
