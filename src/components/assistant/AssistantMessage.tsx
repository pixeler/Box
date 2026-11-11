import React from 'react';
import { RiArrowLeftSLine, RiFileTextLine, RiFolderLine, RiTaskLine } from '@remixicon/react';
import type { AssistantEntity } from '@/lib/ai/client';
import { cn } from '@/lib/utils';

const ENTITY_ICON: Record<AssistantEntity['kind'], React.ElementType> = {
  task: RiTaskLine,
  note: RiFileTextLine,
  project: RiFolderLine,
};

const ENTITY_LABEL: Record<AssistantEntity['kind'], string> = {
  task: 'کار',
  note: 'یادداشت',
  project: 'پروژه',
};

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

/**
 * Models like to paste raw tool output (ids, pipes) into their answer. Ids mean
 * nothing to a reader, so they are removed before anything is shown.
 */
const scrub = (text: string): string =>
  text
    .replace(UUID, '')
    .replace(/\b[0-9a-f]{24,}\b/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ *\n */g, '\n');

const isIdColumn = (cell: string): boolean => /^(id|شناسه|شناسهٔ|#)$/i.test(cell.trim());

const splitRow = (line: string): string[] =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

const inlinePattern = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s]+)/g;

const renderInline = (text: string, keyPrefix: string): React.ReactNode[] => {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = inlinePattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    index += 1;

    if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <code
          key={key}
          dir="ltr"
          className="mx-0.5 rounded bg-secondary/80 px-1 py-0.5 font-mono text-[10.5px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      nodes.push(
        <a
          key={key}
          href={token}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="break-all font-medium text-primary underline decoration-primary/40 underline-offset-2"
        >
          {token}
        </a>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
};

const MarkdownText: React.FC<{ text: string }> = ({ text }) => {
  const lines = scrub(text).split('\n');
  const blocks: React.ReactNode[] = [];
  let index = 0;
  let key = 0;

  while (index < lines.length) {
    const line = lines[index];

    // Fenced code block.
    if (/^\s*```/.test(line)) {
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !/^\s*```/.test(lines[index])) {
        body.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push(
        <pre
          key={`code-${key++}`}
          dir="ltr"
          className="overflow-x-auto rounded-xl bg-secondary/60 p-2.5 text-left font-mono text-[10.5px] leading-relaxed"
        >
          <code>{body.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Table: a row of cells followed by a dashed separator row.
    if (
      /^\s*\|.*\|\s*$/.test(line) &&
      index + 1 < lines.length &&
      /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(lines[index + 1])
    ) {
      const header = splitRow(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) {
        rows.push(splitRow(lines[index]));
        index += 1;
      }
      const keep = header
        .map((cell, column) => (isIdColumn(cell) ? -1 : column))
        .filter((column) => column >= 0);
      const columns = keep.length ? keep : header.map((_, column) => column);
      blocks.push(
        <div key={`table-${key++}`} className="w-full overflow-x-auto rounded-xl border border-border/60">
          <table dir="rtl" className="w-full border-collapse text-right text-[11px]">
            <thead>
              <tr className="bg-secondary/50">
                {columns.map((column) => (
                  <th
                    key={column}
                    className="border-b border-border/60 px-2 py-1.5 font-semibold text-foreground"
                  >
                    {renderInline(header[column] ?? '', `th${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="odd:bg-secondary/15">
                  {columns.map((column) => (
                    <td
                      key={column}
                      className="border-b border-border/30 px-2 py-1.5 align-top last:border-b-0"
                    >
                      {renderInline(row[column] ?? '', `td${rowIndex}-${column}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Horizontal rule: models use it as a section break.
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<hr key={`hr-${key++}`} className="my-2 border-border/50" />);
      index += 1;
      continue;
    }

    // Bullet list, gathered so its rows stay tight.
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*•]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*•]\s+/, ''));
        index += 1;
      }
      blocks.push(
        <ul key={`ul-${key++}`} className="space-y-1 ps-0.5">
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className="flex gap-1.5">
              <span className="mt-[7px] size-1 shrink-0 rounded-full bg-current opacity-40" />
              <span className="min-w-0 flex-1">{renderInline(item, `li${key}-${itemIndex}`)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+[.)]\s+/, ''));
        index += 1;
      }
      blocks.push(
        <ol key={`ol-${key++}`} className="space-y-1 ps-0.5">
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className="flex gap-1.5">
              <span className="shrink-0 tabular-nums opacity-60">{itemIndex + 1}.</span>
              <span className="min-w-0 flex-1">{renderInline(item, `oi${key}-${itemIndex}`)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    const heading = /^\s*(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      blocks.push(
        <p
          key={`h-${key++}`}
          className={cn(
            'pt-1 font-bold text-foreground',
            level <= 2 ? 'text-[13px]' : 'text-[12px]'
          )}
        >
          {renderInline(heading[2], `hh${key}`)}
        </p>
      );
      index += 1;
      continue;
    }

    if (!line.trim()) {
      blocks.push(<span key={`gap-${key++}`} className="block h-1" />);
      index += 1;
      continue;
    }

    // A paragraph keeps its own line breaks, which is how chat replies read.
    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^\s*(```|#{1,4}\s|[-*•]\s|\d+[.)]\s|\|)/.test(lines[index]) &&
      !/^\s*([-*_])\1{2,}\s*$/.test(lines[index])
    ) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push(
      <p key={`p-${key++}`} className="break-words">
        {paragraph.map((part, partIndex) => (
          <React.Fragment key={partIndex}>
            {partIndex > 0 && <br />}
            {renderInline(part, `pp${key}-${partIndex}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="space-y-1.5">{blocks}</div>;
};

interface AssistantMessageProps {
  role: 'user' | 'assistant';
  text: string;
  entities?: AssistantEntity[];
  onOpenEntity?: (entity: AssistantEntity) => void;
  onCopy?: (text: string) => void;
}

export const AssistantMessage: React.FC<AssistantMessageProps> = ({
  role,
  text,
  entities = [],
  onOpenEntity,
  onCopy,
}) => {
  const isUser = role === 'user';

  return (
    <div className={cn('chat-bubble-in group flex flex-col gap-1.5', isUser ? 'items-start' : 'items-end')}>
      <div
        className={cn(
          'max-w-[94%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-[1.85] shadow-sm',
          isUser
            ? 'ms-auto rounded-br-md bg-primary text-primary-foreground'
            : 'me-auto rounded-bl-md border border-border/60 bg-card text-foreground'
        )}
      >
        <MarkdownText text={text} />
      </div>

      {entities.length > 0 && (
        <div className="me-auto flex flex-wrap gap-1">
          {entities.map((entity) => {
            const Icon = ENTITY_ICON[entity.kind];
            return (
              <button
                key={`${entity.kind}-${entity.id}`}
                type="button"
                onClick={() => onOpenEntity?.(entity)}
                title={`باز کردن ${ENTITY_LABEL[entity.kind]}`}
                className="flex max-w-full items-center gap-1 rounded-full border border-border/70 bg-secondary/50 px-2 py-1 text-[10px] text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10"
              >
                <Icon className="size-3 shrink-0 text-primary" />
                <span className="truncate">{entity.title}</span>
                <RiArrowLeftSLine className="size-3 shrink-0 text-muted-foreground" />
              </button>
            );
          })}
        </div>
      )}

      {!isUser && text && onCopy && (
        <button
          type="button"
          onClick={() => onCopy(text)}
          className="me-1 text-[9px] text-muted-foreground/0 transition-colors group-hover:text-muted-foreground/80 hover:!text-foreground"
        >
          کپی
        </button>
      )}
    </div>
  );
};
