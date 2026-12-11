import { z } from 'zod';

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;
const isoDatetimeSchema = z.string().datetime({ offset: true });

function parseQueryDate(bound: 'start' | 'end') {
  return z.preprocess(
    emptyToUndefined,
    z
      .string()
      .transform((value, ctx) => {
        if (dateOnlyPattern.test(value)) {
          const suffix = bound === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';
          const parsed = new Date(`${value}${suffix}`);
          if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid date.' });
            return z.NEVER;
          }
          return parsed;
        }

        const dtResult = isoDatetimeSchema.safeParse(value);
        if (!dtResult.success) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Must be an ISO date (YYYY-MM-DD) or ISO datetime string.',
          });
          return z.NEVER;
        }

        return new Date(dtResult.data);
      })
      .optional(),
  );
}

const optionalTrimmedString = z.preprocess(
  emptyToUndefined,
  z.string().trim().min(1).optional(),
);

const optionalNonNegativePrice = z.preprocess(
  emptyToUndefined,
  z.coerce.number().finite().nonnegative().optional(),
);

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z
    .string()
    .trim()
    .email()
    .transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(72),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1),
});

export const eventSchema = z.object({
  code: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(150),
  venue: z.string().trim().min(2).max(150),
  category: z.string().trim().min(2).max(60),
  startsAt: z.coerce.date(),
  ticketPrice: z.number().finite().nonnegative(),
  seatsAvailable: z.number().int().nonnegative(),
});

export const eventUpdateSchema = eventSchema.partial();

export const idParamSchema = z.string().trim().min(1);

export const ticketsSchema = z.object({
  tickets: z.number().int().min(1),
});

export const seatsSchema = z.object({
  seats: z.number().int().min(1),
});

export const searchSchema = z
  .object({
    name: optionalTrimmedString,
    venue: optionalTrimmedString,
    category: optionalTrimmedString,
    dateFrom: parseQueryDate('start'),
    dateTo: parseQueryDate('end'),
    minPrice: optionalNonNegativePrice,
    maxPrice: optionalNonNegativePrice,
  })
  .superRefine((data, ctx) => {
    if (data.dateFrom && data.dateTo && data.dateFrom > data.dateTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dateTo'],
        message: 'dateTo must be greater than or equal to dateFrom.',
      });
    }
    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxPrice'],
        message: 'maxPrice must be greater than or equal to minPrice.',
      });
    }
  });
