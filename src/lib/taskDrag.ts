import type React from 'react';

/**
 * Shared task drag payload helpers. Every drag source writes the same two
 * formats and every drop target reads them the same way, so a card can travel
 * between Inbox, Calendar, Today, Upcoming and Boxes without losing its id.
 */
export function setTaskDragData(
  event: React.DragEvent,
  taskId: string,
  options?: { migrate?: boolean }
): void {
  if (!event.dataTransfer) return;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('application/x-task-id', taskId);
  event.dataTransfer.setData('text/plain', options?.migrate ? `migrate:${taskId}` : taskId);
}

/** Reads a task id from any drag payload, stripping the old `migrate:` prefix. */
export function getTaskDragId(event: React.DragEvent): string | null {
  const dt = event.dataTransfer;
  if (!dt) return null;
  const xId = dt.getData('application/x-task-id');
  if (xId) return xId;
  const plain = dt.getData('text/plain');
  if (!plain) return null;
  if (plain.startsWith('migrate:')) {
    const id = plain.slice('migrate:'.length);
    return id || null;
  }
  return plain;
}

/** True when the drag carries a task (used while hovering, before data is readable). */
export function hasTaskDrag(event: React.DragEvent): boolean {
  const types = Array.from(event.dataTransfer?.types ?? []);
  return types.includes('application/x-task-id') || types.includes('text/plain');
}
