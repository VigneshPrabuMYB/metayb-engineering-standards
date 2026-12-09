import type { ArgumentMetadata } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { ValidationError } from '../../errors/errors';
import { createValidationPipe } from '../validation';

class Tag {
  @IsString()
  @MaxLength(10)
  label!: string;
}

class CreateThing {
  @IsString()
  @MaxLength(20)
  title!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @ValidateNested()
  @Type(() => Tag)
  tag!: Tag;
}

const meta: ArgumentMetadata = { type: 'body', metatype: CreateThing };
const pipe = createValidationPipe();

async function problems(body: unknown): Promise<unknown> {
  try {
    await pipe.transform(body, meta);
    return undefined;
  } catch (e) {
    expect(e).toBeInstanceOf(ValidationError);
    return (e as ValidationError).details;
  }
}

describe('createValidationPipe', () => {
  it('accepts a valid body and returns a typed instance', async () => {
    const out = await pipe.transform({ title: 'ok', quantity: 2, tag: { label: 'a' } }, meta);
    expect(out).toBeInstanceOf(CreateThing);
  });

  it('rejects unknown fields (mass assignment)', async () => {
    expect(await problems({ title: 'ok', quantity: 2, tag: { label: 'a' }, ownerId: 'someone' })).toEqual({
      fields: [{ field: 'ownerId', rules: ['whitelistValidation'] }],
    });
  });

  it('names fields and rules, including nested ones, never the submitted values', async () => {
    const details = await problems({ title: 'x'.repeat(50), quantity: 0, tag: { label: 'way-too-long-label' } });
    expect(details).toEqual({
      fields: [
        { field: 'title', rules: ['maxLength'] },
        { field: 'quantity', rules: ['min'] },
        { field: 'tag.label', rules: ['maxLength'] },
      ],
    });
    expect(JSON.stringify(details)).not.toMatch(/way-too-long/);
  });

  it('does not convert types implicitly', async () => {
    expect(await problems({ title: 'ok', quantity: '2', tag: { label: 'a' } })).toEqual({
      fields: [{ field: 'quantity', rules: ['isInt', 'min'] }],
    });
  });
});
