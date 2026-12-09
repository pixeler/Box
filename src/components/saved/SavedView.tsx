import React, { useEffect, useMemo, useState } from 'react';
import type { Note, Tag } from '@/types/models';
import { noteRepo, tagRepo } from '@/repositories';
import { getTagColor } from '@/components/tags/tagTheme';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import {
  RiAddLine,
  RiAlarmLine,
  RiBookmarkLine,
  RiDeleteBinLine,
  RiExternalLinkLine,
  RiGlobalLine,
} from '@remixicon/react';

export interface SavedViewProps {
  onOpenNote: (note: Note) => void;
}

function extractDomain(rawUrl: string): string {
  try {
    const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    return new URL(normalized).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * Save for Later (`ذخیره‌شده‌ها`) view inspired by Woday (`v5`):
 * Quick-paste URL capture, domain/reminder filtering, rich link cards,
 * and full `+` property support via Note Side-Peek.
 */
export const SavedView: React.FC<SavedViewProps> = ({ onOpenNote }) => {
  const [links, setLinks] = useState<Note[]>([]);
  const [tagsMap, setTagsMap] = useState<Record<string, Tag>>({});
  const [urlDraft, setUrlDraft] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [domainFilter, setDomainFilter] = useState<string | null>(null);

  const load = async () => {
    try {
      const [allNotes, allTags] = await Promise.all([noteRepo.list(), tagRepo.listAll()]);
      setLinks(
        allNotes
          .filter((n) => n.type === 'link')
          .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
      );
      const map: Record<string, Tag> = {};
      allTags.forEach((t) => (map[t.id] = t));
      setTagsMap(map);
    } catch {}
  };

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener('box:data-changed', refresh);
    return () => window.removeEventListener('box:data-changed', refresh);
  }, []);

  const domains = useMemo(() => {
    const set = new Set<string>();
    links.forEach((l) => {
      if (l.url_domain) set.add(l.url_domain);
    });
    return Array.from(set);
  }, [links]);

  const visibleLinks = useMemo(
    () => (domainFilter ? links.filter((l) => l.url_domain === domainFilter) : links),
    [links, domainFilter]
  );

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeUrl(urlDraft);
    if (!normalized) return;
    const domain = extractDomain(normalized);
    const title = titleDraft.trim() || domain;
    const created = await noteRepo.create({
      entry_id: null,
      type: 'link',
      title,
      body: normalized,
      url: normalized,
      url_domain: domain,
      tag_ids: [],
    });
    setLinks((prev) => [created, ...prev]);
    setUrlDraft('');
    setTitleDraft('');
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    toast.show('لینک در «ذخیره‌شده‌ها» ذخیره شد');
  };

  const handleDelete = async (id: string) => {
    await noteRepo.softDelete(id);
    setLinks((prev) => prev.filter((l) => l.id !== id));
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    toast.show('لینک حذف شد');
  };

  return (
    <div dir="rtl" className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <PageHeader
        title="ذخیره‌شده‌ها"
        description={`${toPersianDigits(links.length)} لینک ذخیره‌شده`}
        icon={<RiBookmarkLine className="size-[18px]" />}
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* Quick URL Capture */}
          <form
            onSubmit={(e) => void handleSaveLink(e)}
            className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-card/80 p-3 sm:flex-row"
          >
            <input
              dir="ltr"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://example.com/article"
              className="h-9 flex-1 rounded-xl border border-border/60 bg-background/80 px-3 text-left text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground/65 focus:border-ring"
            />
            <input
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="عنوان دلخواه (اختیاری)"
              className="h-9 rounded-xl border border-border/60 bg-background/80 px-3 text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground/65 focus:border-ring sm:w-52"
            />
            <Button type="submit" variant="primary" size="md" disabled={!urlDraft.trim()} className="h-9 px-4">
              <RiAddLine className="size-4" />
              <span>ذخیره</span>
            </Button>
          </form>

          {/* Domain Filter Chips */}
          {domains.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip active={!domainFilter} onClick={() => setDomainFilter(null)}>
                همه
              </Chip>
              {domains.map((domain) => (
                <Chip
                  key={domain}
                  active={domainFilter === domain}
                  onClick={() => setDomainFilter(domainFilter === domain ? null : domain)}
                >
                  {domain}
                </Chip>
              ))}
            </div>
          )}

          {/* Link Cards Grid */}
          {visibleLinks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/65 bg-card/30 px-6 py-14 text-center">
              <RiBookmarkLine className="mb-2 size-8 text-muted-foreground/45" />
              <p className="text-[13.5px] font-medium text-foreground">
                هنوز لینکی برای مطالعه بعدی ذخیره نکرده‌اید
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                نشانی هر مقاله، ویدیو یا سایت را در کادر بالا وارد کنید تا همیشه در دسترس باشد
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleLinks.map((item) => (
                <div
                  key={item.id}
                  className="task-item-card group flex flex-col justify-between gap-3 rounded-2xl border border-border/65 bg-card/85 p-3.5 text-right transition-colors hover:border-border"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/70 px-2 py-0.5 text-[10.5px] text-muted-foreground">
                        <RiGlobalLine className="size-3" />
                        <span className="max-w-[140px] truncate">{item.url_domain || 'لینک'}</span>
                      </span>
                      <div className="flex items-center gap-1">
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            title="باز کردن در مرورگر"
                            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                          >
                            <RiExternalLinkLine className="size-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          title="حذف"
                          aria-label="حذف لینک"
                          className="flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-100 transition-opacity hover:bg-destructive/10 hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <RiDeleteBinLine className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenNote(item)}
                      className="line-clamp-2 cursor-pointer text-right text-[13.5px] font-semibold leading-snug text-foreground underline-offset-4 hover:underline"
                    >
                      {item.title}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.reminder && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                        <RiAlarmLine className="size-3" />
                        <span>{toPersianDigits(item.reminder)}</span>
                      </span>
                    )}
                    {(item.tag_ids ?? []).slice(0, 2).map((tid) => {
                      const tag = tagsMap[tid];
                      if (!tag) return null;
                      const c = getTagColor(tag);
                      return (
                        <span
                          key={tid}
                          className={cn('rounded-full px-2 py-0.5 text-[10px]', c.tint, c.text)}
                        >
                          #{tag.name}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
