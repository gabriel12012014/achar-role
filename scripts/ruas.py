"""Gera a base de trechos do GeoSampa. Requer Python 3.10+, curl e pyproj."""
import csv, gzip, io, json, re, subprocess, unicodedata
from pathlib import Path
from collections import defaultdict
from pyproj import Transformer

URL = ('https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/ows?service=WFS'
       '&version=2.0.0&request=GetFeature&typeNames=geoportal:segmento_logradouro'
       '&outputFormat=csv&sortBy=cd_identificador&count=10200')
output = Path(__file__).resolve().parents[1] / 'data' / 'ruas.json.gz'
to_geo = Transformer.from_crs(31983, 4326, always_xy=True)
titles = dict(DR='DOUTOR', PROF='PROFESSOR', S='SAO', PDE='PADRE', ENG='ENGENHEIRO',
              GAL='GENERAL', CEL='CORONEL', STA='SANTA', BR='BARAO', STO='SANTO',
              MAL='MARECHAL', CONS='CONSELHEIRO', MIN='MINISTRO', CAP='CAPITAO',
              DESEM='DESEMBARGADOR', NSRA='NOSSA SENHORA', BRIG='BRIGADEIRO',
              PRES='PRESIDENTE', COMEN='COMENDADOR', SEN='SENADOR', MAJ='MAJOR',
              DEP='DEPUTADO', GOV='GOVERNADOR', VER='VEREADOR', ALM='ALMIRANTE',
              VISC='VISCONDE', DRA='DOUTORA', PROFª='PROFESSORA', PROFA='PROFESSORA')
types = dict(R='RUA', AV='AVENIDA', PC='PRACA', TV='TRAVESSA', AL='ALAMEDA',
             LG='LARGO', ES='ESTRADA', RV='RODOVIA', VD='VIADUTO', PQ='PARQUE',
             VL='VILA', PS='PASSAGEM', PTE='PONTE', VE='VIELA', VIA='VIA')

def pages():
    offset = 0
    while True:
        url = URL + '&startIndex=' + str(offset)
        page = subprocess.check_output(['curl','-fsSL','--compressed','--retry','3',url])
        if b'ExceptionReport' in page or not page.startswith(b'FID,'):
            raise ValueError('Resposta WFS incompleta')
        rows = list(csv.DictReader(io.StringIO(page.decode())))
        yield from rows
        offset += len(rows)
        if len(rows) < 10200:
            break

def normalize(text):
    ascii_text = unicodedata.normalize('NFD',text).encode('ascii','ignore').decode()
    return re.sub('[^a-z0-9]+', ' ', ascii_text.lower()).strip()

def process(rows):
    streets = defaultdict(list)
    for row in rows:
        kind = types.get(row['cd_tipo_logradouro'].strip())
        name = row['nm_logradouro'].strip()
        if not kind or not name or name.startswith('SEM DENOMINA'):
            continue
        title = row['cd_titulo_logradouro'].strip()
        prefix = row['tx_preposicao_logradouro']
        street = normalize(' '.join([kind, titles.get(title, title), prefix, name]))
        # Representamos cada segmento por seu centro, sem supor o sentido da numeração.
        line = row['ge_linha']
        if not line.startswith('LINESTRING ('):
            continue
        coords = line[12:-1].split(',')
        endpoints = [tuple(map(float, c.split())) for c in (coords[0], coords[-1])]
        x,y = ((a+b)/2 for a,b in zip(*endpoints))
        lng,lat = to_geo.transform(x,y) if x > 0 else (x,y)
        if not (-46.84 < lng < -46.35 and -24.02 < lat < -23.34):
            continue
        nums = [int(n) for col,n in row.items() if col.startswith('cd_numero_')
                and 'ordem' not in col and n and n.isdigit()] or [0]
        streets[street].append([min(nums),max(nums), round(lat*100000),round(lng*100000)])
    if len(streets) < 30000:
        raise ValueError('A base parece incompleta')
    output.parent.mkdir(exist_ok=True)
    encoded = json.dumps(streets,sort_keys=True,separators=(',', ':')).encode()
    output.write_bytes(gzip.compress(encoded,compresslevel=8,mtime=0))
    print(len(streets), 'nomes de vias e', sum(map(len,streets.values())), 'trechos')

if __name__ == '__main__':
    process(pages())
