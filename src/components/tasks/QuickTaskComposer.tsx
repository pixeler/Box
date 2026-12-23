import React from 'react';
import { TaskComposer, type ComposerKind } from './TaskComposer';

export type ComposerMode = ComposerKind;

export interface QuickTaskComposerProps {
  defaultDueDate?: string;
  defaultBoxId?: string | null;
  allowModeSwitch?: boolean;
  placeholder?: string;
  onCreated?: () => void;
  className?: string;
}

/**
 * Backwards-compatible wrapper: inbox keeps its name, every surface now uses
 * the single TaskComposer implementation.
 */
export const QuickTaskComposer: React.FC<QuickTaskComposerProps> = ({
  defaultDueDate,
  defaultBoxId = null,
  allowModeSwitch = true,
  placeholder,
  onCreated,
  className,
}) => (
  <TaskComposer
    variant="bar"
    defaultDateKey={defaultDueDate}
    defaultBoxId={defaultBoxId}
    modes={allowModeSwitch ? ['task', 'event', 'note'] : ['task']}
    placeholder={placeholder}
    onCreated={onCreated}
    className={className}
  />
);
