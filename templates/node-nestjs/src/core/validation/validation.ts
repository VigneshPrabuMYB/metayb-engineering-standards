// Input validation (guidelines/API-DESIGN.md): every body, query and path parameter goes through a
// DTO class. Unknown fields are rejected (mass assignment), values are converted to the declared
// types, and errors name the field and the rule, never the submitted value.

import { ValidationPipe, type ValidationError as ClassValidatorError } from '@nestjs/common';
import { ValidationError } from '../errors/errors';

export interface FieldProblem {
  field: string;
  rules: string[];
}

export function toFieldProblems(errors: ClassValidatorError[], parent = ''): FieldProblem[] {
  const problems: FieldProblem[] = [];
  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) problems.push({ field, rules: Object.keys(error.constraints).sort() });
    if (error.children?.length) problems.push(...toFieldProblems(error.children, field));
  }
  return problems;
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    validationError: { target: false, value: false },
    exceptionFactory: (errors) => new ValidationError({ fields: toFieldProblems(errors) }),
  });
}
