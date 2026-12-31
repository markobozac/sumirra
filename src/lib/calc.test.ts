import { describe, expect, it } from 'vitest';
import { calculate, type CalcInput } from './calc';

function run(input: CalcInput) {
  const outcome = calculate(input);
  if (!outcome.ok) throw new Error(`unexpected errors: ${outcome.errors.join()}`);
  return outcome.result;
}

describe('test vectors A–I', () => {
  it('A: net 712.00, 2026', () => {
    const expected = {
      net: 71200,
      pension: 3560,
      health: 356,
      centreFee: 8544,
      assemblyFee: 356,
      clientTotal: 84016,
    };
    expect(run({ mode: 'net', amount: 712, year: 2026 }).totals).toMatchObject(expected);
    expect(run({ mode: 'hourly', amount: 7.12, hours: 100, year: 2026 }).totals).toMatchObject(
      expected,
    );
  });

  it('B: budget 1,000.00, 2026', () => {
    const result = run({ mode: 'budget', amount: 1000, year: 2026 });
    expect(result.totals).toMatchObject({
      net: 84746,
      pension: 4237,
      health: 424,
      centreFee: 10170,
      assemblyFee: 424,
      clientTotal: 100001,
    });
    expect(result.budgetDifference).toBe(1);
  });

  it('C: hourly 7.12 without hours gives per-hour figures only', () => {
    const result = run({ mode: 'hourly', amount: 7.12, year: 2026 });
    expect(result.clientPerHour).toBe(840);
    expect(result.hourlyNet).toBe(712);
    expect(result.totals).toBeNull();
  });

  it('D: net 1,000.00, 2026, earned 0', () => {
    const result = run({ mode: 'net', amount: 1000, year: 2026, earnedThisYear: 0 });
    expect(result.totals).toMatchObject({
      clientTotal: 118000,
      tax: 0,
      paidOut: 100000,
      roomTaxFree: 1100000,
    });
    expect(result.warnings).toEqual([]);
  });

  it('E: crosses the tax-free limit', () => {
    const result = run({
      mode: 'net',
      amount: 1000,
      year: 2026,
      earnedThisYear: 11500,
      taxRate: 0.2,
    });
    expect(result.totals).toMatchObject({ taxable: 50000, tax: 10000, paidOut: 90000 });
    expect(result.warnings).toEqual(['crosses_tax_free_limit']);
  });

  it('F: already over the limit, no crossing warning', () => {
    const result = run({
      mode: 'net',
      amount: 1000,
      year: 2026,
      earnedThisYear: 12000,
      taxRate: 0.2,
    });
    expect(result.totals).toMatchObject({ taxable: 100000, tax: 20000, paidOut: 80000 });
    expect(result.warnings).toEqual([]);
  });

  it('G: 2025 limit', () => {
    const result = run({
      mode: 'net',
      amount: 1000,
      year: 2025,
      earnedThisYear: 10000,
      taxRate: 0.2,
    });
    expect(result.totals).toMatchObject({ taxable: 20000, tax: 4000, paidOut: 96000 });
  });

  it('H: crosses the dependent limit', () => {
    const result = run({ mode: 'net', amount: 1000, year: 2025, earnedThisYear: 3000 });
    expect(result.warnings).toEqual(['crosses_dependent_limit']);
    expect(result.totals).toMatchObject({ tax: 0, roomDependent: 0 });
  });

  it('I: below the minimum hourly wage', () => {
    const result = run({ mode: 'hourly', amount: 6, hours: 10, year: 2026 });
    expect(result.warnings).toEqual(['below_min_hourly']);
    expect(result.totals?.net).toBe(6000);
  });
});

describe('rules beyond the vectors', () => {
  it('returns integers for awkward inputs', () => {
    for (const amount of [0, 0.01, 0.1 + 0.2, 1.005, 33.333, 999_999.99, 1_000_000]) {
      for (const mode of ['net', 'budget', 'hourly'] as const) {
        const result = run({
          mode,
          amount,
          hours: 7.5,
          year: 2026,
          earnedThisYear: 11_999.99,
          taxRate: 0.236,
        });
        const { totals, warnings, ...rest } = result;
        expect(warnings).toBeInstanceOf(Array);
        for (const value of [...Object.values(totals ?? {}), ...Object.values(rest)]) {
          expect(Number.isSafeInteger(value)).toBe(true);
        }
      }
    }
  });

  it('rounds half up to the cent', () => {
    // 0.10 × 5 % = 0.005 → 0.01; 1.00 × 0.5 % = 0.005 → 0.01
    expect(run({ mode: 'net', amount: 0.1, year: 2026 }).totals?.pension).toBe(1);
    expect(run({ mode: 'net', amount: 1, year: 2026 }).totals?.health).toBe(1);
    expect(run({ mode: 'net', amount: 1.005, year: 2026 }).totals?.net).toBe(101);
  });

  it('stays exact at the input limits', () => {
    const totals = run({
      mode: 'hourly',
      amount: 1_000_000,
      hours: 10_000,
      year: 2026,
      taxRate: 0.4,
    }).totals;
    expect(totals?.net).toBe(1_000_000_000_000);
    expect(totals?.tax).toBe((1_000_000_000_000 - 1_200_000) * 0.4);
  });

  it('checks the minimum on the unrounded hourly rate in net mode', () => {
    expect(run({ mode: 'net', amount: 65.59, hours: 10, year: 2026 }).warnings).toEqual([
      'below_min_hourly',
    ]);
    expect(run({ mode: 'net', amount: 65.6, hours: 10, year: 2026 }).warnings).toEqual([]);
  });

  it('2027: minimum 7.06 per hour, limit 12,000', () => {
    expect(run({ mode: 'hourly', amount: 7.05, year: 2027 }).warnings).toEqual([
      'below_min_hourly',
    ]);
    expect(run({ mode: 'hourly', amount: 7.06, year: 2027 }).warnings).toEqual([]);
    expect(run({ mode: 'net', amount: 1000, year: 2027 }).totals?.roomTaxFree).toBe(1_100_000);
  });

  it('reports the unknown dependent limit for 2024', () => {
    const result = run({ mode: 'net', amount: 5000, year: 2024 });
    expect(result.totals?.roomDependent).toBeNull();
    expect(result.warnings).toEqual(['unknown_dependent_limit']);
  });

  it('counts reaching a limit exactly as crossing it', () => {
    expect(run({ mode: 'net', amount: 3600, year: 2026 }).warnings).toEqual([
      'crosses_dependent_limit',
    ]);
  });

  it('handles zero hours without dividing by zero', () => {
    const result = run({ mode: 'net', amount: 100, hours: 0, year: 2026 });
    expect(result.hourlyNet).toBeUndefined();
    expect(result.warnings).toEqual([]);
  });

  it.each([
    [{ mode: 'net', amount: -1, year: 2026 }, ['amount']],
    [{ mode: 'net', amount: NaN, year: 2026 }, ['amount']],
    [{ mode: 'net', amount: 1_000_000.01, year: 2026 }, ['amount']],
    [{ mode: 'net', amount: 1, hours: 10_001, year: 2026 }, ['hours']],
    [{ mode: 'net', amount: 1, year: 2026, earnedThisYear: -1 }, ['earnedThisYear']],
    [{ mode: 'net', amount: 1, year: 2026, taxRate: 0.41 }, ['taxRate']],
    [{ mode: 'net', amount: 1, year: 2023 }, ['year']],
    [{ mode: 'gross', amount: -1, year: 2026 }, ['mode', 'amount']],
  ])('rejects %j', (input, errors) => {
    expect(calculate(input as CalcInput)).toEqual({ ok: false, errors });
  });
});
