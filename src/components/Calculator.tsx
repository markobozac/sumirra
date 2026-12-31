import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  calculate,
  DEFAULT_PARAMS,
  type CalcResult,
  type InputField,
  type Mode,
  type Warning,
  type Year,
} from '../lib/calc';
import { fromQuery, parseHrNumber, toQuery, type FormState } from '../lib/form';
import { formatCents, formatPercent, toCents } from '../lib/money';
import './calculator.css';

const YEARS = Object.keys(DEFAULT_PARAMS.years);
const LAST_YEAR = YEARS[YEARS.length - 1] as string;
const rates = DEFAULT_PARAMS.client_rates;

const MODES: Array<{ value: Mode; tab: string; amount: string }> = [
  { value: 'net', tab: 'Iznos na ugovoru (neto)', amount: 'Iznos na ugovoru, neto (€)' },
  { value: 'budget', tab: 'Budžet naručitelja', amount: 'Budžet naručitelja (€)' },
  { value: 'hourly', tab: 'Satnica', amount: 'Neto satnica (€)' },
];

const ERRORS: Partial<Record<InputField, string>> = {
  amount: 'Upiši iznos od 0 do 1.000.000 €.',
  hours: 'Upiši broj sati od 0 do 10.000 ili ostavi prazno.',
  earnedThisYear: 'Upiši iznos od 0 do 1.000.000 €.',
  taxRate: 'Upiši stopu od 0 do 40 %.',
};

/** The latest supported year that is not after the given calendar year. */
export const supportedYear = (year: number): string =>
  [...YEARS].reverse().find((y) => Number(y) <= year) ?? (YEARS[0] as string);

const optional = (text: string) => (text.trim() === '' ? undefined : parseHrNumber(text));

function warningText(warning: Warning, year: string): string {
  const params = DEFAULT_PARAMS.years[year];
  switch (warning) {
    case 'below_min_hourly':
      return `Satnica je ispod minimalne studentske satnice za ${year}., koja iznosi ${formatCents(toCents(DEFAULT_PARAMS.minHourly[year] ?? 0))} neto po satu.`;
    case 'crosses_dependent_limit':
      return `Ovim ugovorom dosežeš ili prelaziš ${formatCents(toCents(params?.dependent_limit ?? 0))} godišnje, pa te roditelji možda više neće moći prijaviti kao uzdržavanog člana.`;
    case 'crosses_tax_free_limit':
      return `Ovim ugovorom dosežeš ili prelaziš neoporezivi prag od ${formatCents(toCents(params?.tax_free_limit ?? 0))} godišnje, pa se na iznos iznad praga obračunava porez na dohodak.`;
    case 'unknown_dependent_limit':
      return `Za ${year}. nemamo podatak o pragu za uzdržavanog člana, pa ga kalkulator ne provjerava.`;
  }
}

function Row({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) {
  return (
    <div class={strong ? 'row total' : 'row'}>
      <dt>{label}</dt>
      <dd>{formatCents(cents)}</dd>
    </div>
  );
}

function Results({ result, year }: { result: CalcResult; year: string }) {
  const { totals } = result;
  if (!totals) {
    return (
      <section class="block" aria-labelledby="po-satu">
        <h2 id="po-satu">Po satu</h2>
        <dl>
          <Row label="Student dobiva, neto po satu" cents={result.hourlyNet ?? 0} />
          <Row label="Naručitelj plaća po satu" cents={result.clientPerHour ?? 0} strong />
        </dl>
        <p class="hint">Upiši broj sati za ukupni iznos, porez i godišnje pragove.</p>
      </section>
    );
  }

  const parts = [
    { name: 'Student', cents: totals.net, color: 'var(--chart-1)' },
    { name: 'Naknade', cents: totals.centreFee + totals.assemblyFee, color: 'var(--chart-2)' },
    { name: 'Doprinosi', cents: totals.pension + totals.health, color: 'var(--chart-3)' },
  ];
  const flag = DEFAULT_PARAMS.years[year]?.dependent_limit_flag;
  const taxFlag = DEFAULT_PARAMS.years[year]?.tax_free_limit_flag;

  return (
    <>
      <section class="block" aria-labelledby="narucitelj">
        <h2 id="narucitelj">Naručitelj plaća</h2>
        {totals.clientTotal > 0 && (
          <>
            <div class="split" aria-hidden="true">
              {parts.map((p) => (
                <span key={p.name} style={{ flexGrow: p.cents, background: p.color }} />
              ))}
            </div>
            <ul class="legend">
              {parts.map((p) => (
                <li key={p.name}>
                  <i style={{ background: p.color }} />
                  {p.name} {formatPercent(p.cents / totals.clientTotal)}
                </li>
              ))}
            </ul>
          </>
        )}
        <dl>
          <Row label="Neto studentu" cents={totals.net} />
          <Row label={`MIO I. stup, ${formatPercent(rates.pension)}`} cents={totals.pension} />
          <Row label={`Zdravstveno, ${formatPercent(rates.health)}`} cents={totals.health} />
          <Row
            label={`Naknada SC-u, ${formatPercent(rates.centre_fee)}`}
            cents={totals.centreFee}
          />
          <Row
            label={`Naknada studentskom zboru, ${formatPercent(rates.assembly_fee)}`}
            cents={totals.assemblyFee}
          />
          <Row label="Ukupno" cents={totals.clientTotal} strong />
        </dl>
        {result.clientPerHour !== undefined && (
          <p class="hint">Trošak naručitelja po satu: {formatCents(result.clientPerHour)}.</p>
        )}
        {!!result.budgetDifference && (
          <p class="hint">
            Zbog zaokruživanja ukupni iznos odstupa od budžeta za{' '}
            {formatCents(result.budgetDifference)}.
          </p>
        )}
      </section>

      <section class="block" aria-labelledby="student">
        <h2 id="student">Student dobiva</h2>
        <dl>
          <Row label="Iznos na ugovoru" cents={totals.net} />
          <Row label="Porez na dohodak" cents={totals.tax} />
          <Row label="Isplata" cents={totals.paidOut} strong />
          <div class="row">
            <dt>
              Preostalo do neoporezivog praga
              {taxFlag && <span class="note">prag za {year}. još treba potvrditi</span>}
            </dt>
            <dd>{formatCents(totals.roomTaxFree)}</dd>
          </div>
          <div class="row">
            <dt>
              Preostalo do praga za uzdržavanog člana
              {flag && <span class="note">prag za {year}. još treba potvrditi</span>}
            </dt>
            <dd>
              {totals.roomDependent === null
                ? 'podatak nije dostupan'
                : formatCents(totals.roomDependent)}
            </dd>
          </div>
        </dl>
        {result.hourlyNet !== undefined && (
          <p class="hint">Neto satnica: {formatCents(result.hourlyNet)}.</p>
        )}
      </section>
    </>
  );
}

export default function Calculator({ defaultYear = LAST_YEAR }: { defaultYear?: string }) {
  const [form, setForm] = useState<FormState>({
    mode: 'net',
    iznos: '1000',
    sati: '',
    godina: defaultYear,
    zaradeno: '0',
    stopa: '20',
  });
  const edited = useRef(false);

  // The server-rendered markup shows the defaults; the URL and today's year apply after hydration.
  useEffect(() => {
    const godina = supportedYear(new Date().getFullYear());
    setForm((current) => ({ ...current, godina, ...fromQuery(location.search, YEARS) }));
  }, []);

  useEffect(() => {
    if (edited.current) history.replaceState(null, '', `?${toQuery(form)}`);
  }, [form]);

  const update = (patch: Partial<FormState>) => {
    edited.current = true;
    setForm((current) => ({ ...current, ...patch }));
  };

  const outcome = useMemo(
    () =>
      calculate({
        mode: form.mode,
        amount: parseHrNumber(form.iznos),
        hours: optional(form.sati),
        year: Number(form.godina) as Year,
        earnedThisYear: optional(form.zaradeno),
        taxRate: form.stopa.trim() === '' ? undefined : parseHrNumber(form.stopa) / 100,
      }),
    [form],
  );
  const errors = outcome.ok ? [] : outcome.errors;

  const field = (
    name: 'iznos' | 'sati' | 'zaradeno' | 'stopa',
    label: string,
    error: InputField,
    hint?: string,
  ) => {
    const invalid = errors.includes(error);
    const describedBy = [hint && `${name}-hint`, invalid && `${name}-error`].filter(Boolean);
    return (
      <div class="field">
        <label for={name}>{label}</label>
        <input
          id={name}
          name={name}
          type="text"
          inputMode="decimal"
          autocomplete="off"
          value={form[name]}
          aria-invalid={invalid}
          aria-describedby={describedBy.join(' ') || undefined}
          onInput={(event) => update({ [name]: event.currentTarget.value })}
        />
        {hint && (
          <span class="hint" id={`${name}-hint`}>
            {hint}
          </span>
        )}
        {invalid && (
          <span class="error" id={`${name}-error`}>
            {ERRORS[error]}
          </span>
        )}
      </div>
    );
  };

  const amountLabel = MODES.find((m) => m.value === form.mode)?.amount ?? '';

  return (
    <div class="calculator">
      <form onSubmit={(event) => event.preventDefault()}>
        <fieldset class="tabs">
          <legend>Što znaš?</legend>
          {MODES.map((m) => (
            <label key={m.value}>
              <input
                type="radio"
                name="mode"
                value={m.value}
                checked={form.mode === m.value}
                onChange={() => update({ mode: m.value })}
              />
              <span>{m.tab}</span>
            </label>
          ))}
        </fieldset>
        {field('iznos', amountLabel, 'amount')}
        {field('sati', 'Broj sati (neobavezno)', 'hours')}
        <div class="field">
          <label for="godina">Godina</label>
          <select
            id="godina"
            name="godina"
            value={form.godina}
            onChange={(event) => update({ godina: event.currentTarget.value })}
          >
            {YEARS.map((year) => (
              <option key={year} value={year}>
                {year}.
              </option>
            ))}
          </select>
        </div>
        {field(
          'zaradeno',
          'Već zarađeno ove godine na studentskim ugovorima (€)',
          'earnedThisYear',
        )}
        {field('stopa', 'Stopa poreza na dohodak (%)', 'taxRate', 'ovisi o mjestu prebivališta')}
      </form>

      <div class="results" aria-live="polite">
        {outcome.ok ? (
          <>
            {outcome.result.warnings.length > 0 && (
              <ul class="warnings">
                {outcome.result.warnings.map((warning) => (
                  <li key={warning}>{warningText(warning, form.godina)}</li>
                ))}
              </ul>
            )}
            <Results result={outcome.result} year={form.godina} />
          </>
        ) : (
          <p>Ispravi označena polja i izračun će se pojaviti ovdje.</p>
        )}
      </div>
    </div>
  );
}
