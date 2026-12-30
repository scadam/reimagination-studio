import { z } from 'zod';

/** The outcome case as the studio stores it, for checking what arrives from a browser or a workshop pack. */
const text = (max: number) => z.string().max(max);
const Basis = z.enum(['evidence', 'research', 'assumption', 'input']);
const Figure = z.object({ value: z.number().finite().nullable(), basis: Basis, source: text(1000).optional(), quote: text(2000).optional() });
const Labelled = Figure.extend({ label: text(240) });
const Profile = z.object({ people: Figure, runs: Figure, months: Figure.optional() });
const AppCost = z.object({ label: text(120), users: Figure, calls: Figure, rate: Figure, workiqCalls: Figure, workiqRate: Figure });
const NoRiskAdjustment = { value: 0, basis: 'assumption' as const };
const ThreeMonths = { value: 3, basis: 'assumption' as const };

/**
 * The current case, every text capped and at most 12 outcomes. A case from the browser (PATCH /api/workshops/<id>) that does not match
 * it is refused; a workshop pack may carry this or the legacy shape.
 */
export const CaseSchema = z.object({
  version: z.literal(2),
  currency: z.string().regex(/^[A-Z]{3}$/),
  headline: text(1000).optional(),
  challenge: text(1000).optional(),
  solution: text(1000).optional(),
  complexity: z.object({ level: z.enum(['low', 'medium', 'high']), reason: text(600) }).optional(),
  // Cases from before these existed arrive without them: no risk adjustment, and the usual ramp.
  riskAdjustment: Figure.default(NoRiskAdjustment),
  rampMonths: Figure.default(ThreeMonths),
  team: z.object({
    role: text(300), owner: text(300), industry: text(300), constraint: z.enum(['capacity', 'budget', 'none']), note: text(1000), use: text(600).optional(),
  }),
  work: z.object({ item: text(90), items: text(90), perMonth: Figure, hoursToday: Figure, hoursWithAgent: Figure, people: Figure }),
  outcomes: z.array(z.object({
    id: z.string().regex(/^[\w-]{1,60}$/),
    name: text(300), measure: text(300),
    unit: z.enum(['%', 'number', 'days', 'hours', 'minutes', 'money']), better: z.enum(['up', 'down']),
    baseline: Figure, target: Figure, kind: z.enum(['cash', 'value', 'kpi']),
    scale: Labelled.optional(), worth: Labelled.optional(), atStake: Labelled.optional(),
    link: text(1000),
    goal: z.enum(['revenue', 'cost', 'risk']).optional(), strategy: text(300).optional(), indicator: z.enum(['lagging', 'leading']).optional(), skill: text(100).optional(), noMoney: text(400).optional(),
    why: text(700).optional(), share: Figure.optional(), effect: Figure.optional(),
    owner: text(300).optional(), headline: z.boolean().optional(), mine: z.boolean().optional(),
  })).max(12),
  cost: z.object({
    pricePerCredit: Figure,
    run: z.object({ low: Figure, high: Figure }),
    buildRun: z.object({ low: Figure, high: Figure }),
    runsPerItem: Figure,
    builders: Profile,
    earlyAdopters: Profile,
    app: AppCost.optional(),
    other: Labelled.optional(),
    oneOff: Labelled.optional(),
    drivers: z.object({ model: text(600), context: text(600), reasoning: text(600), tools: text(600), iterations: text(600) }),
  }),
  notes: z.array(text(2000)).max(30),
  // Optional: cases from before the rollout, and cases whose rollout nobody has set, have none.
  rollout: z.object({
    start: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    ramp: z.number().int().min(0).max(24),
    waves: z.array(z.object({
      id: z.string().regex(/^[\w-]{1,40}$/), name: text(80), users: z.number().int().min(0).max(10_000_000), start: z.number().int().min(1).max(24),
    })).max(8),
  }).optional(),
  legacy: z.boolean().optional(),
});

/** The case as it was before outcomes; still accepted from older workshop packs, and converted when read. */
export const LegacyCaseSchema = z.object({
  outcome: z.object({ name: text(400), unit: text(120), definition: text(4000) }),
  currency: z.string().regex(/^[A-Z]{3}$/).catch('GBP'),
  drivers: z.array(z.object({
    id: z.string().min(1).max(100), label: text(400), group: z.enum(['volume', 'today', 'agent', 'value', 'custom']), unit: text(120),
    value: z.number().nullable(), formula: text(1000).optional(), basis: z.enum(['evidence', 'assumption', 'input']),
    source: text(1000).optional(), quote: text(2000).optional(),
  })).max(200),
  notes: z.array(text(4000)).max(100),
  headline: text(2000).optional(),
});
