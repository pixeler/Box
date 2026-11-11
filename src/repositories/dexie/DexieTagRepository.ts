import { db } from '@/lib/db/dexie';
import type { Tag } from '@/types/models';
import type { TagRepository } from '../interfaces';

const cleanName = (name: string) => name.trim().replace(/^#/, '').trim();

export class DexieTagRepository implements TagRepository {
  async create(input: Omit<Tag, 'id' | 'created_at' | 'updated_at'>): Promise<Tag> {
    const name = cleanName(input.name);
    if (!name) throw new Error('invalid-tag-name');
    const duplicate = await db.tags.where('name').equalsIgnoreCase(name).first();
    if (duplicate) throw new Error('duplicate-tag');

    const now = new Date().toISOString();
    const tag: Tag = {
      ...input,
      id: crypto.randomUUID(),
      name,
      source: input.source ?? 'manual',
      created_at: now,
      updated_at: now,
    };
    await db.tags.add(tag);
    return tag;
  }

  async update(id: string, patch: Partial<Tag>): Promise<Tag> {
    const next: Partial<Tag> = { ...patch, updated_at: new Date().toISOString() };
    if (patch.name !== undefined) {
      const name = cleanName(patch.name);
      if (!name) throw new Error('invalid-tag-name');
      next.name = name;
    }
    await db.tags.update(id, next);
    const updated = await db.tags.get(id);
    if (!updated) throw new Error('tag-not-found');
    return updated;
  }

  async getById(id: string): Promise<Tag | null> {
    return (await db.tags.get(id)) ?? null;
  }

  async getByName(name: string): Promise<Tag | null> {
    const clean = cleanName(name);
    if (!clean) return null;
    return (await db.tags.where('name').equalsIgnoreCase(clean).first()) ?? null;
  }

  async getOrCreate(name: string, source: Tag['source'] = 'manual'): Promise<Tag> {
    const clean = cleanName(name);
    const existing = await db.tags.where('name').equalsIgnoreCase(clean).first();
    if (existing) {
      return existing;
    }
    const now = new Date().toISOString();
    const newTag: Tag = {
      id: crypto.randomUUID(),
      name: clean,
      source,
      created_at: now,
      updated_at: now,
    };
    await db.tags.add(newTag);
    return newTag;
  }

  async listAll(): Promise<Tag[]> {
    return db.tags.toArray();
  }
}
