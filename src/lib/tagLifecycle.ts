import { db } from '@/lib/db/dexie';
import { notifyDataChanged } from '@/lib/ai/refresh';

/**
 * Inline tags follow their # text. If the text was edited away, the tag id is
 * dropped from the document before the save, so it can be pruned afterwards.
 */
export async function dropUnmentionedInlineTags(
  tagIds: string[],
  mentionedIds: Set<string>
): Promise<string[]> {
  const tags = await db.tags.bulkGet(tagIds);
  return tagIds.filter((id, index) => {
    const tag = tags[index];
    return !tag || tag.source !== 'inline' || mentionedIds.has(id);
  });
}

/**
 * A tag typed in a note or task is an inline tag. It only exists while some
 * note, task or event still references it; removing that last reference and
 * saving removes the tag itself. Tags the user created directly (the tag page
 * or a picker) are marked manual and survive on their own.
 */
export async function pruneOrphanTags(): Promise<string[]> {
  const [tags, notes, tasks, events] = await Promise.all([
    db.tags.toArray(),
    db.notes.toArray(),
    db.tasks.toArray(),
    db.events.toArray(),
  ]);

  const referenced = new Set<string>();
  notes.forEach((note) => (note.tag_ids || []).forEach((id) => referenced.add(id)));
  tasks.forEach((task) => {
    if (task.status === 'dropped') return;
    (task.tag_ids || []).forEach((id) => referenced.add(id));
  });
  events.forEach((event) => (event.tag_ids || []).forEach((id) => referenced.add(id)));

  const orphanIds = tags
    .filter((tag) => tag.source === 'inline' && !referenced.has(tag.id))
    .map((tag) => tag.id);

  if (!orphanIds.length) return [];
  await db.tags.bulkDelete(orphanIds);
  notifyDataChanged();
  return orphanIds;
}
