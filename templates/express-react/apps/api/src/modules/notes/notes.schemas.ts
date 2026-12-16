// Request schemas for notes (APPLICATION.md, Notes). Strict: unknown and read-only fields are refused.

import { z } from 'zod';

const Title = z.string().trim().min(1).max(200);
const Body = z.string().max(10_000);

export const NoteId = z.strictObject({ id: z.uuid() });

export const SORTS = ['createdAt', '-createdAt'] as const;
export type Sort = (typeof SORTS)[number];

export const ListQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).max(200).optional(),
  sort: z.enum(SORTS).default('-createdAt'),
});

export const CreateNote = z.strictObject({ title: Title, body: Body.default('') });

export const UpdateNote = z
  .strictObject({ version: z.number().int().min(1), title: Title.optional(), body: Body.optional() })
  .refine((input) => input.title !== undefined || input.body !== undefined, {
    message: 'Send a title or a body to change.',
    path: ['title'],
  });

export type ListInput = z.output<typeof ListQuery>;
export type CreateInput = z.output<typeof CreateNote>;
export type UpdateInput = z.output<typeof UpdateNote>;

/** A note as the API returns it: never the owner or the deletion marker. */
export interface NoteView {
  id: string;
  title: string;
  body: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}
