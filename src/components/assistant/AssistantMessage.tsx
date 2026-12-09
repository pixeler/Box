import React, { useState } from 'react';
import {
  RiArrowLeftSLine,
  RiCheckLine,
  RiFileCopyLine,
  RiFileTextLine,
  RiFolderLine,
  RiTaskLine,
} from '@remixicon/react';
import type { AssistantEntity } from '@/lib/ai/client';
import { cn } from '@/lib/utils';
import { Tooltip } from '@/components/ui/tooltip';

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
          className="mx-0.5 rounded-[5px] border border-border/50 bg-secondary/70 px-1.5 py-0.5 font-mono text-[11px] text-foreground"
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
          className="break-all font-medium text-foreground underline decoration-foreground/35 underline-offset-2 transition-colors hover:decoration-foreground"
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
          className="overflow-x-auto rounded-[8px] border border-border/60 bg-background/70 p-2.5 text-left font-mono text-[11px] leading-relaxed text-foreground"
        >
          <code>{body.join('\n')}</code>
        </pre>
      );
      continue;
    }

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
        <div key={`table-${key++}`} className="w-full overflow-x-auto rounded-[8px] border border-border/60">
          <table dir="rtl" className="w-full border-collapse text-right text-[11.5px]">
            <thead>
              <tr className="bg-secondary/50">
                {columns.map((column) => (
                  <th
                    key={column}
                    className="border-b border-border/60 px-2.5 py-1.5 font-semibold text-foreground"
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
                      className="border-b border-border/30 px-2.5 py-1.5 align-top last:border-b-0"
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

    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<hr key={`hr-${key++}`} className="my-2 border-border/50" />);
      index += 1;
      continue;
    }

    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*•]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*•]\s+/, ''));
        index += 1;
      }
      blocks.push(
        <ul key={`ul-${key++}`} className="space-y-1 ps-0.5">
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className="flex gap-2">
              <span className="mt-[8px] size-1 shrink-0 rounded-full bg-current opacity-45" />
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
              <span className="shrink-0 tabular-nums text-subtle">{itemIndex + 1}.</span>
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
            'pt-1 font-semibold text-foreground',
            level <= 2 ? 'text-[13.5px]' : 'text-[12.5px]'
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
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!onCopy) return;
    onCopy(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  if (isUser) {
    return (
      <div className="chat-bubble-in flex justify-start">
        <div className="max-w-[88%] rounded-[12px] rounded-tr-[4px] border border-border/70 bg-secondary/90 px-3 py-2 text-[12.5px] leading-[1.8] text-foreground">
          <MarkdownText text={text} />
        </div>
      </div>
    );
  }

  return (
    <div className="chat-bubble-in group flex flex-col items-stretch gap-2">
      {/* Assistant replies read as calm editorial prose directly on the canvas */}
      <div className="px-0.5 text-[12.5px] leading-[1.85] text-foreground/95">
        <MarkdownText text={text} />
      </div>

      {entities.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {entities.map((entity) => {
            const Icon = ENTITY_ICON[entity.kind];
            return (
              <button
                key={`${entity.kind}-${entity.id}`}
                type="button"
                onClick={() => onOpenEntity?.(entity)}
                className="flex max-w-full items-center gap-1.5 rounded-[7px] border border-border/70 bg-secondary/45 px-2 py-1 text-[11px] text-foreground transition-colors hover:bg-secondary"
              >
                <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{entity.title}</span>
                <span className="shrink-0 text-[10px] text-subtle">{ENTITY_LABEL[entity.kind]}</span>
                <RiArrowLeftSLine className="size-3 shrink-0 text-subtle" />
              </button>
            );
          })}
        </div>
      )}

      {text && onCopy && (
        <div className="flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
          <Tooltip content={copied ? 'کپی شد' : 'کپی پاسخ'} side="bottom" sideOffset={4}>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="کپی پاسخ"
              className="flex size-6 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-secondary hover:text-foreground"
            >
              {copied ? (
                <RiCheckLine className="size-3.5 text-emerald-400" />
              ) : (
                <RiFileCopyLine className="size-3.5" />
              )}
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  );
};
