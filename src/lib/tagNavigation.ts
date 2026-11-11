import { navigate } from './router';

/** Opens the tags page, optionally focused on one tag. */
export function openTagPage(tagId: string | null): void {
  navigate({
    tab: 'notebook',
    folderId: null,
    noteId: null,
    section: 'tags',
    tagId,
  });
}
