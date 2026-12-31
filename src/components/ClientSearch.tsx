import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { counted, LEGAL_FORM_LABELS } from '../lib/format';
import type { LegalForm } from '../db/schema';
import { createSearch, NO_FILTERS, type Filters, type SearchIndex } from '../lib/search';
import './client-search.css';

const PAGE = 50;
/** Filter ↔ query parameter. */
const PARAMS = {
  q: 'q',
  centre: 'centar',
  year: 'godina',
  form: 'oblik',
  minLists: 'min',
  sort: 'red',
} as const;

function fromUrl(search: string): Filters {
  const query = new URLSearchParams(search);
  const text = (key: keyof typeof PARAMS) => (query.get(PARAMS[key]) ?? '').slice(0, 100);
  const sort = text('sort');
  const min = Number(text('minLists'));
  return {
    q: text('q'),
    centre: text('centre'),
    year: text('year'),
    form: text('form'),
    minLists: Number.isInteger(min) && min > 0 ? min : 1,
    sort: sort === 'lists' || sort === 'name' ? sort : 'relevance',
  };
}

function toUrl(filters: Filters): string {
  const query = new URLSearchParams();
  for (const key of Object.keys(PARAMS) as Array<keyof typeof PARAMS>) {
    if (filters[key] !== NO_FILTERS[key]) query.set(PARAMS[key], String(filters[key]));
  }
  return query.size ? `?${query}` : location.pathname;
}

interface Props {
  indexUrl: string;
  /** Folder of the client pages, with a slash at the end. */
  base: string;
}

export default function ClientSearch({ indexUrl, base }: Props) {
  const [index, setIndex] = useState<SearchIndex>();
  const [failed, setFailed] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [shown, setShown] = useState(PAGE);
  const edited = useRef(false);

  useEffect(() => {
    setFilters(fromUrl(location.search));
    fetch(indexUrl)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<SearchIndex>;
      })
      .then(setIndex)
      .catch(() => setFailed(true));
  }, [indexUrl]);

  useEffect(() => {
    if (edited.current) history.replaceState(null, '', toUrl(filters));
  }, [filters]);

  const search = useMemo(() => index && createSearch(index), [index]);
  const found = useMemo(() => search?.(filters), [search, filters]);
  const update = (patch: Partial<Filters>) => {
    edited.current = true;
    setShown(PAGE);
    setFilters((current) => ({ ...current, ...patch }));
  };

  const years = index ? [...new Set(index.lists.map(([, year]) => year))].sort() : [];
  const withLists = new Set(index?.lists.map(([centre]) => centre));

  const select = (
    key: 'centre' | 'year' | 'form' | 'sort',
    label: string,
    options: Array<[string, string]>,
  ) => (
    <div class="field">
      <label for={`f-${key}`}>{label}</label>
      <select
        id={`f-${key}`}
        value={filters[key]}
        onChange={(event) => update({ [key]: event.currentTarget.value })}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div class="client-search">
      <form role="search" onSubmit={(event) => event.preventDefault()}>
        <div class="field wide">
          <label for="f-q">Naziv ili mjesto</label>
          <input
            id="f-q"
            type="search"
            autocomplete="off"
            maxLength={100}
            value={filters.q}
            onInput={(event) => update({ q: event.currentTarget.value })}
          />
        </div>
        {select('centre', 'Centar', [
          ['', 'svi'],
          ...Object.entries(index?.centres ?? {}).filter(([id]) => withLists.has(id)),
        ])}
        {select('year', 'Godina', [
          ['', 'sve'],
          ...years.map((y): [string, string] => [String(y), `${y}.`]),
        ])}
        {select('form', 'Pravni oblik', [
          ['', 'svi'],
          ...(index?.forms ?? []).map((f): [string, string] => [
            f,
            LEGAL_FORM_LABELS[f as LegalForm],
          ]),
        ])}
        <div class="field">
          <label for="f-min">Najmanje popisa</label>
          <input
            id="f-min"
            type="number"
            min="1"
            max={index?.lists.length ?? 28}
            value={filters.minLists}
            onInput={(event) =>
              update({ minLists: Math.max(1, Math.trunc(Number(event.currentTarget.value)) || 1) })
            }
          />
        </div>
        {select('sort', 'Poredaj', [
          ['relevance', 'po važnosti'],
          ['lists', 'po broju popisa'],
          ['name', 'po nazivu'],
        ])}
      </form>

      <p role="status">
        {failed
          ? 'Popis se nije učitao. Osvježi stranicu ili otvori abecedni popis.'
          : !found
            ? 'Učitavam popis…'
            : found.results.length === 0
              ? 'Nema naručitelja za ove uvjete. Pokušaj s kraćim nazivom ili ukloni filtre.'
              : `${counted(found.results.length, ['naručitelj', 'naručitelja', 'naručitelja'])}${
                  found.approximate ? ' sličnog naziva, jer točnog podudaranja nema' : ''
                }`}
      </p>

      {index && found && found.results.length > 0 && (
        <>
          <ul class="results">
            {found.results.slice(0, shown).map((entry) => {
              const lists = index.lists.filter((_, bit) => entry.bits & (1 << bit));
              const byCentre = new Map<string, number[]>();
              for (const [centre, year] of lists) {
                byCentre.set(centre, [...(byCentre.get(centre) ?? []), year]);
              }
              return (
                <li key={entry.slug}>
                  <a href={`${base}${entry.slug}.html`}>{entry.name}</a>
                  {entry.place && <span class="place">{entry.place}</span>}
                  {lists.some(([, , ocr]) => ocr) && (
                    <span class="flag" title="Barem jedan popis strojno je pročitan iz skena.">
                      OCR
                    </span>
                  )}
                  <span class="chips">
                    {[...byCentre].map(([centre, listYears]) => (
                      <span key={centre}>
                        <b>{index.centres[centre]}</b> {listYears.map((y) => `${y}.`).join(' ')}
                      </span>
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
          {found.results.length > shown && (
            <button type="button" onClick={() => setShown(shown + PAGE)}>
              Prikaži još {Math.min(PAGE, found.results.length - shown)}
            </button>
          )}
        </>
      )}
    </div>
  );
}
