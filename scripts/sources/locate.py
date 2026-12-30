"""Register the original reports: data/source-documents.json (files and hashes) and
data/source-pages.json (the page each imported value is printed on).

Run by hand when the originals change; the site build only reads the two JSON files.
Needs Python 3 with PyMuPDF:  python3 scripts/sources/locate.py

A page is recorded only when the value itself is found there. No match, or matches on several
pages, means no page. In client lists, a row between two rows found on the same page gets that
page too (a name broken across lines cannot be matched by itself).
"""
import collections, hashlib, json, os, re, sqlite3, unicodedata
import fitz

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FOLDER = 'SC Izvješća'
ZGQ = 'Izvjesce-o-raspodjeli-i-namjenskom-koristenju-prihoda-od-posredovanja-pri-obavljanju-studentskih-poslova-za-'
RI5 = 'Izvjee_po_Zakonu_o_obavljanju_studentskih_poslova_l_5_st_4_za_%d_godinu.pdf'
VZ5 = 'Izvjesce-po-Zakonu-o-obavljanju-studentskih-poslova-cl.'
PU14 = 'izvjestaj_po_zakonu_o_obavljanju_studentskih_poslova_'
PU5 = 'izvjestaj_o_naruciteljima_posla_'
LIST, ART14, Q = ('art5', 'list'), ('art14',), ('questionnaire',)

# centre, year, report types in the file, part of the report (None = the whole report), file
FILES = [
    ('ZG', 2018, ('art5',), None, 'izvjestaj_o_obavljanju_st.poslova_2018.pdf'),
    ('ZG', 2019, ('art5',), None, 'godisnji_izvjestaj_2019_student_servis.pdf'),
    ('ZG', 2020, ('art5',), None, 'Izvjestaj-o-naruciteljima-posla-broju-posredovanja-u-2020.pdf'),
    ('ZG', 2021, ('art5',), None, 'izvjestaj_servisa_za_2021_prema_clanku_5.pdf'),
    ('ZG', 2022, ('art5',), None, 'Izvjestaj_Studentskog_centra_u_Zagrebu_o_naruciteljima_posla_broju_posredovanju_i_ostvarenoj_naknadi_u_2022.pdf'),
    ('ZG', 2023, ('art5',), None, 'Izvjestaj-o-naruciteljima-posla-broju-posredovanja.-potpisan.pdf'),
    ('ZG', 2024, ('art5',), None, 'Godisnji-izvjestaj-Studentskog-centra-u-Zagrebu-sukladno-clanku-5.-stavak-4.Zakona-o-obvaljanju-studentskih-poslova-za-2024.pdf'),
    ('ZG', 2025, ('art5',), None, 'Izvjestaj-o-naruciteljima-posla-broju-posredovanja-i-nakadi-u-2025.pdf'),
    ('ZG', 2020, Q, None, 'IZVJEsceE-potpisano-za-objavu.pdf'),
    ('ZG', 2021, Q, None, 'izvjesce_o_raspodjeli_i_koristenju_prihoda_studentskih_poslova_2021.pdf'),
    ('ZG', 2022, Q, None, ZGQ + '2022.pdf'),
    ('ZG', 2023, Q, None, ZGQ + '2023.pdf'),
    ('ZG', 2024, Q, None, ZGQ + '2024.-godinu.pdf'),
    ('ZG', 2025, Q, None, ZGQ + '2025.pdf'),
    ('RI', 2019, LIST, None, RI5 % 2019),
    ('RI', 2020, LIST, None, 'Izvjee_po_l_5_st_4_Zakona_o_obavljanju_studentskih_poslova.pdf'),
    ('RI', 2021, LIST, None, RI5 % 2021),
    ('RI', 2022, LIST, None, RI5 % 2022),
    ('RI', 2023, LIST, None, 'Izvjee_po_l_5_st_4_Zakona_o_obavljanju_studentskih_poslova_za_2023_godinu.pdf'),
    ('RI', 2024, LIST, None, 'Izvjesce_po_cl_5_st_4_Zakona_o_obavljanju_studentskih_poslova_za_2024_godinu.pdf'),
    ('RI', 2025, LIST, None, 'Izvjesce-po-cl.-5.-st.-4.-Zakona-o-obavljanju-studentskih-poslova-za-2025.-godinu.pdf'),
    ('RI', 2019, ART14, None, 'Izvjee_po_Zakonu_o_obavljanju_studentskih_poslova_l_14_st_7_za_2019_godinu.pdf'),
    ('RI', 2020, ART14, None, 'Izvjee_po_l_14_st_7_Zakona_o_obavljanju_studentskih_poslova.pdf'),
    ('RI', 2021, ART14, None, 'Izvjee_po_Zakonu_o_obavljanju_studentskih_poslova_l_14_st_7__za_2021_godinu.pdf'),
    ('RI', 2022, ART14, None, 'Izvjee_po_l_14_st_7_Zakona_o_obavljanju_studentskih_poslova_002.pdf'),
    ('RI', 2023, ART14, None, 'Izvjee_po_l_14_st_7_Zakona_o_obavljanju_studentskih_poslova_za_2023_godinu.pdf'),
    ('RI', 2024, ART14, None, 'Izvjesce_po_cl_14_st_7_Zakona_o_obavljanju_studentskih_poslova.pdf'),
    ('RI', 2025, ART14, None, 'Izvjesce-po-cl.-14.-st.-7.-Zakona-o-obavljanju-studentskih-poslova-za-2025.-godinu.pdf'),
    ('VZ', 2019, LIST, None, VZ5 + '5.-st.4.-za-2019.g..pdf'),
    ('VZ', 2020, LIST, None, 'izvjesce-po-zakonu-o-obavljanju-studentskih-poslova-cl5-st4-za-2020g.pdf'),
    ('VZ', 2021, LIST, None, 'Narucitelji_2021.pdf'),
    ('VZ', 2022, LIST, None, VZ5 + '5.-st.4.-za-2022.g.pdf'),
    ('VZ', 2023, LIST, None, 'Izvjesce-cl.-5.st_.4_2023-1.pdf'),
    ('VZ', 2024, LIST, None, 'Izvjesce-cl.-12.st_.1_2024.pdf'),
    ('VZ', 2025, LIST, None, 'Izvjesce-cl.-5.st_.4_2025.pdf'),
    ('VZ', 2020, ART14, 'projects', '49_SC_STUDENTSKI-CENTAR-VARAZDIN_studentske_aktivnosti_2020_WEB.pdf'),
    ('VZ', 2021, ART14, 'projects', '49_SC_STUDENTSKI-CENTAR-VARAZDIN_studentske_aktivnosti_2021-ZA-WEB.pdf'),
    ('VZ', 2022, ART14, 'projects', VZ5 + '-14.-st.-7.-za-2022.-godinu-1.-dio.pdf'),
    ('VZ', 2023, ART14, 'projects', 'SC_Varazdin_studentske_aktivnosti_2023_za-web.pdf'),
    ('VZ', 2024, ART14, 'projects', 'SCV_studentske_aktivnosti_2024_web-1.pdf'),
    ('VZ', 2025, ART14, 'projects', 'SC_Varazdin_studentske_aktivnosti_2025_1.pdf'),
    ('VZ', 2019, ART14, 'investments', VZ5 + '14.-st.7.-za-2019.g.-2.-dio.pdf'),
    ('VZ', 2020, ART14, 'investments', 'Izvjestaj_o_namjenskom_koristenju_prihoda_2020.pdf'),
    ('VZ', 2021, ART14, 'investments', '57_SC_Varazdin_ulaganja_2021-1.pdf'),
    ('VZ', 2022, ART14, 'investments', 'SC_Varazdin_ulaganja_2022.pdf'),
    ('VZ', 2024, ART14, 'investments', '57_SC_Varazdin_ulaganja_2024.pdf'),
    ('VZ', 2025, ART14, 'investments', VZ5 + '-14.-st.-7.-za-2025.2.-dio.pdf'),
    ('PU', 2019, LIST, None, 'izvjestaj_2019.pdf'),
    ('PU', 2020, LIST, None, 'skm_c224e21030110090.pdf'),
    ('PU', 2021, LIST, None, PU5 + '_za_2021_g.pdf'),
    ('PU', 2022, LIST, None, 'izvjestaj_narucitelji_posredovanje_naknada_2022_god.pdf'),
    ('PU', 2023, LIST, None, PU5 + '2023.pdf'),
    ('PU', 2024, LIST, None, PU5 + 'o_broju_posredovanja_i_o_ukupno_ostvarenoj_naknadi_za_2024_godinu.pdf'),
    ('PU', 2025, LIST, None, PU5 + 'o_broju_posredovanja_i_o_ukupno_ostvarenoj_naknadi_za_2025_godinu.pdf'),
    ('PU', 2019, ART14, None, 'izvjestaj_o_obavljanju_studentskih_poslova_cl14_st7_za_2019_godinu.pdf'),
    ('PU', 2020, ART14, None, PU14 + 'cl14_st7.pdf'),
    ('PU', 2021, ART14, None, PU14 + 'cl_4_st_7_za_2021_godinu.pdf'),
    ('PU', 2022, ART14, None, PU14 + 'za_2022_godinu.pdf'),
    ('PU', 2023, ART14, None, PU14 + 'cl14_st7_za_2023.pdf'),
    ('PU', 2024, ART14, None, PU14 + 'cl14_st7_za_2024_godinu_ulaganja.pdf'),
    ('PU', 2025, ART14, None, PU14 + 'cl14_st7_za_2025_godinu_ulaganja.pdf'),
    ('OS', 2019, LIST, None, 'popis-naručitelja-posla-za-web.pdf'),
    ('OS', 2020, LIST, None, 'POPIS-POSLODAVACA.pdf'),
    ('OS', 2022, LIST, None, 'popis.pdf'),
    ('OS', 2023, LIST, None, '2024popis-2.pdf'),
    ('OS', 2024, LIST, None, 'poslodvci-web.pdf'),
    ('OS', 2025, LIST, None, 'POSLODAVCI-2025.g-3.xlsx'),
    ('OS', 2019, ART14, None, 'branka.pdf'),
    ('OS', 2023, ART14, None, '2024izvjesaj-2.pdf'),
    ('OS', 2024, ART14, None, 'IZVJESCE-WEB.pdf'),
    ('OS', 2025, ART14, None, 'Izvjesce-o-koristenju-prihoda-od-poslovanja-pri-obavljanju-studentskih-poslova-2025.-godina.pdf'),
    ('ST', 2023, LIST, None, 'Izvještaj o naručiteljima 2023 (1).pdf'),
]

# Zagreb questionnaire: page of each question, read from the documents (2020 and 2023-2025 are scans).
ZG_PAGES = {
    2020: {2: '1.5 1.6', 4: '2.1 2.2 3.1', 5: '3.2 3.5 3.6 3.7', 6: '3.8 spol 4.1 4.2',
           7: '4.3 4.4 4.5 4.6 4.7 4.8', 8: '4.10 5.1 5.2', 9: '5.3 5.4 5.5'},
    2023: {2: '1.5 1.6', 8: '2.1 2.2', 9: '3.1 3.2 clanovi cl', 10: '3.5 3.6 3.7 3.8 3.9 spol 4.1',
           11: '4.2 4.3 4.4 4.5 4.6 4.7 4.8', 12: '4.10 5.1 5.2 5.3 5.4 5.5'},
    2024: {2: '1.5', 3: '1.6', 5: '2.1', 6: '2.2 2.3', 7: '3.1', 8: '3.2 clanovi cl', 9: '3.5 3.6 3.7',
           10: '3.8 3.9', 11: 'spol 4.1', 12: '4.2 4.3 4.4', 13: '4.5 4.6', 14: '4.7', 15: '4.8',
           16: '4.10 5.1', 17: '5.2 5.3 5.4', 18: '5.5'},
}
ZG_PAGES[2025] = ZG_PAGES[2024]
ZG_QUESTION = {y: {q: p for p, qs in pages.items() for q in qs.split()} for y, pages in ZG_PAGES.items()}
ZG_ACTIVITY = {'prehrana': '5.1', 'smještaj': '5.2', 'posredovanje': '5.3', 'kulturno-zabavna': '5.4',
               'sportsko-rekreacijska': '5.5'}
# Scans whose Art. 5 totals and Art. 14 statement were read on page 1.
FIRST_PAGE = {('ZG', y) for y in range(2018, 2026)} | {('PU', 2020)} | {('OS', y) for y in (2019, 2020, 2022, 2023, 2024)}

nfc = lambda s: unicodedata.normalize('NFC', s)
on_disk = {nfc(f): os.path.join(ROOT, d, f) for d in os.listdir(ROOT) if nfc(d) == FOLDER
           for f in os.listdir(os.path.join(ROOT, d))}
squash = lambda s: re.sub(r'[\W_]+', '', nfc(s or '').casefold())


def printed(v):
    """Ways a report may print an amount or a count."""
    hr = f'{v:,.2f}'.translate(str.maketrans(',.', '.,'))
    out = {hr, hr.replace('.', ''), f'{v:.2f}', f'{v:,.2f}'}
    if v == int(v):
        n = f'{int(v):,}'
        out |= {n, n.replace(',', '.'), n.replace(',', ' '), n.replace(',', '')}
    elif round(v, 1) == v:
        out |= {f'{v:.1f}', hr[:-1], hr[:-1].replace('.', '')}
    return out


class Doc:
    def __init__(self, path):
        self.text = [p.get_text() for p in fitz.open(path)]
        # Some tables break a number at its separator: "1.234 ,56".
        self.joined = [re.sub(r'(?<=\d)\s+(?=[.,]\d)|(?<=[.,])\s+(?=\d)', '', t) for t in self.text]
        self.squashed = [squash(t) for t in self.text]
        self.is_text = sum(map(len, self.squashed)) > 100 * len(self.text) or len(self.squashed[0]) > 50

    def pages_with(self, value):
        rx = re.compile('|'.join(r'(?<![\d.,])' + re.escape(p) + r'(?![\d]|[.,]\d)' for p in printed(value)))
        return {i for i, ts in enumerate(zip(self.text, self.joined), 1) if any(map(rx.search, ts))}


def single(pages):
    return next(iter(pages)) if len(pages) == 1 else None


def list_pages(doc, names):
    """Follow the list page by page; move on only when a following name is on that page too."""
    keys = [squash(n) for n in names]
    on = lambda i, p: i < len(keys) and len(keys[i]) > 1 and keys[i] in doc.squashed[p]
    pages, page = [], 0
    for i in range(len(keys)):
        hit = page if on(i, page) else None
        if hit is None:
            hit = next((p for p in range(page + 1, min(page + 3, len(doc.squashed)))
                        if on(i, p) and (i + 1 == len(keys) or any(on(j, p) for j in range(i + 1, i + 4)))), None)
        if hit is not None:
            page = hit
        pages.append(None if hit is None else hit + 1)
    return pages


def main():
    db = sqlite3.connect(f'file:{ROOT}/data/prototype/sumirra.db?mode=ro', uri=True)
    for table in ('sazetak_cl5', 'vrijednost', 'ulaganje', 'ulaganje_stavka', 'aktivnost_05', 'ostalo_cl14'):
        # The importer looks pages up by row number.
        assert db.execute(f'select count(*) = max(rowid) and min(rowid) = 1 from {table}').fetchone()[0], table
    documents, docs = [], {}
    for centre, year, types, part, name in FILES:
        path = on_disk[nfc(name)]
        fmt, count = 'xlsx', None
        if path.endswith('.pdf'):
            doc = Doc(path)
            fmt, count = ('text_pdf' if doc.is_text else 'scan'), len(doc.text)
            if doc.is_text:
                for t in types:
                    docs[centre, year, t, part] = doc
        documents.append(dict(centre=centre, year=year, reportTypes=list(types), part=part, file=nfc(name),
                              sha256=hashlib.sha256(open(path, 'rb').read()).hexdigest(), format=fmt, pages=count))
    find = lambda c, y, t, part=None: docs.get((c, y, t, part)) or docs.get((c, y, t, None))

    out = collections.defaultdict(dict)
    stats = collections.defaultdict(lambda: [0, 0])

    def put(table, rowid, key, page):
        stats[table, key][1] += 1
        if page:
            stats[table, key][0] += 1
            out[table][str(rowid)] = page

    for rid, c, y, fee, contracts in db.execute(
            'select rowid, centar, godina, naknada_12_izvorno, broj_posredovanja from sazetak_cl5'):
        d = find(c, y, 'art5')
        if d:
            hits = d.pages_with(fee) if fee else set()
            page = single(hits & d.pages_with(contracts) if contracts else hits)
        else:
            page = 1 if (c, y) in FIRST_PAGE else None
        put('sazetak_cl5', rid, f'{c}{y}', page)

    def questionnaire(year, question, value):
        d = find('ZG', year, 'questionnaire')
        if not d:
            return ZG_QUESTION[year].get(question)
        # Text PDF: the answer has to follow its own question on the same page.
        question = {'clanovi': '3.3', 'cl': '3.4', 'spol': '3.10'}.get(question, question)
        rx = re.compile(r'(?m)^\s*' + re.escape(question) + r'\.[^\n]*(?:\n(?!\s*[1-6]\.\d)[^\n]*)*')
        value_rx = re.compile('|'.join(r'(?m:^\s*' + re.escape(p) + r'\s*$)' for p in printed(value)))
        return single({i for i, text in enumerate(d.text, 1)
                       if any(value_rx.search(m.group()) for m in rx.finditer(text))})

    for rid, y, code, x in db.execute('select rowid, godina, pokazatelj, vrijednost_izvorna from vrijednost'):
        put('vrijednost', rid, f'ZG{y}', questionnaire(y, code.split('_')[0], x))
    for rid, y, activity, x in db.execute('select rowid, godina, djelatnost, iznos_izvorni from ulaganje where centar = "ZG"'):
        put('ulaganje', rid, f'ZG{y}', questionnaire(y, ZG_ACTIVITY[activity], x))
    for rid, c, y, x in db.execute('select rowid, centar, godina, iznos_izvorni from ulaganje where centar <> "ZG"'):
        d = find(c, y, 'art14', 'investments')
        put('ulaganje', rid, f'{c}{y}', d and x and single(d.pages_with(x)))
    for rid, c, y, x in db.execute('select rowid, centar, godina, iznos_izvorni from ulaganje_stavka'):
        d = find(c, y, 'art14', 'investments')
        put('ulaganje_stavka', rid, f'{c}{y}', d and x and single(d.pages_with(x)))
    for rid, c, y, x, title in db.execute('select rowid, centar, godina, odobreno_izvorno, naziv from aktivnost_05'):
        d = find(c, y, 'art14', 'projects')
        pages = d.pages_with(x) if d and x else set()
        if len(pages) > 1:  # the same amount on several pages: the title decides
            pages = {p for p in pages if squash(title)[:30] in d.squashed[p - 1]}
        put('aktivnost_05', rid, f'{c}{y}', single(pages))
    for rid, c, y, x in db.execute('select rowid, centar, godina, vrijednost_izvorna from ostalo_cl14'):
        d = find(c, y, 'art14', 'projects')
        page = single(d.pages_with(x)) if d and x else 1 if c == 'OS' and x is None else None
        put('ostalo_cl14', rid, f'{c}{y}', page)

    lists = {}
    for c, y in db.execute('select distinct centar, godina from narucitelj_pojava order by 1, 2').fetchall():
        d = find(c, y, 'list')
        rows = db.execute('select redni_broj, naziv_izvorni from narucitelj_pojava where centar=? and godina=? order by redni_broj', (c, y)).fetchall()
        if not d:
            continue
        pages = list_pages(d, [r[1] for r in rows])
        stats['list', f'{c}{y}'] = [sum(p is not None for p in pages), len(pages)]
        ranges = {}
        for (n, _), p in zip(rows, pages):
            if p:
                lo, hi = ranges.get(p, (n, n))
                ranges[p] = (min(lo, n), max(hi, n))
        lists[f'{c}:{y}'] = [[p, lo, hi] for p, (lo, hi) in sorted(ranges.items())]

    for (table, key), (n, total) in sorted(stats.items()):
        print(f'{table:16} {key:7} {n}/{total}')
    for name, data in (('source-documents', documents), ('source-pages', dict(rows=out, lists=lists))):
        with open(f'{ROOT}/data/{name}.json', 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1 if name == 'source-documents' else None)
            f.write('\n')


if __name__ == '__main__':
    main()
