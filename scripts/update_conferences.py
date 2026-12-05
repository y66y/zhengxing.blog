"""Fetch official main-track dates; keep unknown times unknown. Run from any directory."""
import concurrent.futures
import datetime as dt
import json
import re
import urllib.request
from pathlib import Path
from bs4 import BeautifulSoup
from dateutil import parser

ROOT = Path(__file__).resolve().parents[1]
UTC = dt.timezone.utc
NOW = dt.datetime.now(UTC)
MONTH = r'(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
DATE = re.compile(rf'{MONTH}\.?\s+\d{{1,2}}(?:st|nd|rd|th)?(?:,|\s)\s*\x27?\d{{2,4}}\b|\d{{1,2}}\s+{MONTH}\.?\s+\d{{4}}\b|\d{{4}}-\d{{2}}-\d{{2}}', re.I)
KEY = re.compile(r'abstract|paper.*(?:registration|deadline|due|submission|notification)|submission.*deadline|notification|final decisions?|early.reject|first.stage|phase.?1|reviews released|commitment deadline', re.I)
EXCLUDE = re.compile(r'workshop|tutorial|sponsor|reviewer|chairs?|competition|attendee|affinity|expo|demo|dataset|position|social|educational|journal presentation|published journal|site preference|location assignment', re.I)

def clean(s):
    return re.sub(r'\s+', ' ', s).strip()

def url_for(c, year):
    return c['url_template'].format(year=year, short=str(year)[-2:])

def convert(raw, html, label, global_aoe=False):
    match = re.search(r'"(\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2} UTC)"', html)
    if match:
        instant = dt.datetime.strptime(match[1], '%Y/%m/%d %H:%M:%S UTC').replace(tzinfo=UTC)
        return dict(instant=instant.isoformat(), precision='second', original=raw)
    match = DATE.search(raw)
    if not match:
        return dict(original=raw, precision='unknown')
    day = parser.parse(match[0].replace("'", '')).date()
    clock = re.search(r'(\d{1,2})[:.](\d{2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?', raw, re.I)
    aoe = bool(re.search(r'AoE|Anywhere on Earth|UTC\s*[-−]\s*12', raw, re.I)) or global_aoe
    zone = None
    if aoe:
        zone = dt.timezone(dt.timedelta(hours=-12))
    elif re.search(r'\bUTC\b', raw):
        zone = UTC
    elif re.search(r'\bPST\b', raw):
        zone = dt.timezone(dt.timedelta(hours=-8))
    elif re.search(r'\bPDT\b', raw):
        zone = dt.timezone(dt.timedelta(hours=-7))
    if clock and zone:
        h, minute, sec = int(clock[1]), int(clock[2]), int(clock[3] or 0)
        if clock[4]:
            h = h % 12 + (12 if clock[4].lower().startswith('p') else 0)
    elif aoe and re.search(r'deadline|due|submission|registration', label, re.I):
        h, minute, sec = 23, 59, 59
    else:
        return dict(date=day.isoformat(), precision='date', original=raw)
    instant = dt.datetime.combine(day, dt.time(h, minute, sec), zone).astimezone(UTC)
    return dict(instant=instant.isoformat(), precision='minute' if clock else 'end-of-day', original=raw)

def extract(html, name=''):
    soup = BeautifulSoup(html, 'html.parser')
    for tag in soup.select('del,s,strike'):
        tag.decompose()
    text = clean(soup.get_text(' ', strip=True))
    aoe = bool(re.search(r'all (?:\w+\s+){0,3}deadlines.{0,100}(?:anywhere on earth|AoE|UTC.?-?12)|Important Dates \(AoE\)', text, re.I))
    events = []
    def add(label, raw, source='', context=''):
        label = clean(label).strip(': ')
        label = re.sub(r'^\(tentative\):?\s*', '', label, flags=re.I)
        label = re.sub(r':?\s*(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?', '', label).strip(' :,')
        label = re.sub(r'\s*(?:at )?\(?\d{1,2}:\d{2}.*(?:AOE|UTC-12)\)?', '', label, flags=re.I).strip()
        if not KEY.search(label) or EXCLUDE.search(label) or len(label)>150:
            return
        if context and re.search(r'long papers|short papers|summer|winter|cycle', context, re.I):
            label += ' · ' + context
        event = dict(label=label, **convert(raw, source, label, aoe))
        if 'tentative' in raw.lower():
            event['tentative'] = True
        events.append(event)
    # Official ICML / ICLR / CVF tables include several separate tracks in one table.
    for table in soup.find_all('table'):
        heading = table.find_previous(['h2','h3','h4'])
        context = clean(heading.get_text(' ',strip=True)) if heading else ''
        headers = [clean(x.get_text(' ',strip=True)) for x in table.select('tr:first-child th,tr:first-child td')]
        for row in table.find_all('tr'):
            cells = row.find_all(['td','th'], recursive=False)
            if len(cells)==1 and cells[0].get('colspan'):
                context = clean(cells[0].get_text(' ',strip=True)); continue
            if EXCLUDE.search(context):
                continue
            values = [clean(x.get_text(' ',strip=True)) for x in cells]
            for i, label in enumerate(values):
                if not KEY.search(label) or DATE.search(label) or len(label)>150:
                    continue
                others = [(j,v) for j,v in enumerate(values) if j!=i and (DATE.search(v) or re.fullmatch(r'TBD|TBA|To be announced',v,re.I))]
                for j, raw in others:
                    round_name = headers[j] if len(others)>1 and j<len(headers) else context
                    add(label, raw, str(row) if len(others)==1 else '', round_name)
                break
    # ICASSP's event cards contain a site clock unrelated to the cutoff: ignore that clock.
    for card in soup.select('.evenz-post__event__c'):
        label, day = card.select_one('h2'), card.select_one('.evenz-post__event__d')
        if label and day:
            add(label.get_text(' ',strip=True),day.get_text(' ',strip=True))
    if not events:
        for tag in soup.select('script,style,nav,footer,header'):
            tag.decompose()
        lines = [clean(x) for x in soup.get_text('\n',strip=True).splitlines() if clean(x)]
        context = 'First Cycle' if name=='KDD' and 'First Cycle' in text else ''
        for i,line in enumerate(lines):
            if re.fullmatch(r'(?:Summer|Fall|Winter) Cycle',line,re.I): context=line
            if not KEY.search(line) or len(line)>150: continue
            # A label/date in the same line is safest. AAAI uses date then label.
            if DATE.search(line):
                raw=line
                label=DATE.sub('',line)
                label=re.sub(r'^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*,?\s*','',label).strip(' :,-')
            elif re.search(rf'\d{{1,2}}\b\s+{MONTH}|{MONTH}\s+\d{{1,2}}\b',line,re.I):
                raw=line;label=line.split(':',1)[-1].strip()
            else:
                order=[i-1,i+1] if name=='AAAI' else [i+1,i-1]
                raw=next((lines[j] for j in order if 0<=j<len(lines) and len(lines[j])<100 and DATE.search(lines[j]) and not KEY.search(lines[j])),None)
                label=line
            if name=='AAAI' and line.lower()=='paper submission': continue
            if raw: add(label,raw,context=context)
    result=[]; seen=set()
    for e in events:
        # Avoid repeated sidebar summaries of the same official milestone.
        key=e['label'].lower()
        if key not in seen: seen.add(key);result.append(e)
    return result[:32]

def discover_end(html, year):
    """Use explicit event metadata / meeting-date ranges, never deadline or rebuttal dates."""
    soup=BeautifulSoup(html,'html.parser'); candidates=[]
    for script in soup.select('script[type="application/ld+json"]'):
        try:
            obj=json.loads(script.string or '')
            for item in obj if isinstance(obj,list) else [obj]:
                if isinstance(item,dict) and item.get('endDate') and 'Event' in str(item.get('@type','')):
                    day=parser.parse(item['endDate']).date()
                    if day.year==year:candidates.append(day)
        except (ValueError,TypeError):pass
    text=clean(soup.get_text(' ',strip=True))
    # The dated header precedes submission milestones on the supported official pages.
    header=re.split(r'Important Dates|Dates and Deadlines|Call for Papers|Paper Submission',text,flags=re.I)[0][:2200]
    for m in re.finditer(rf'({MONTH})\s+(\d{{1,2}})(?:st|nd|rd|th)?\s*[-–—]\s*(?:({MONTH})\s+)?(\d{{1,2}})(?:st|nd|rd|th)?\s*,?\s*({year})',header,re.I):
        candidates.append(parser.parse(f'{m[3] or m[1]} {m[4]}, {year}').date())
    return max(candidates).isoformat() if candidates else ''

def final_decisions_passed(c, now):
    """All known rounds must have a confirmed final decision; date-only uses Beijing dates."""
    groups = {}
    for event in c.get('events', []):
        group = event['label'].rsplit(' · ', 1)[1] if ' · ' in event['label'] else ''
        groups.setdefault(group, []).append(event)
    if not groups or len(groups) < c.get('expected_rounds', 1):
        return False
    beijing_day = now.astimezone(dt.timezone(dt.timedelta(hours=8))).date()
    for events in groups.values():
        finals = [e for e in events if
                  re.search(r'notification|final decisions?', e['label'], re.I) and
                  not re.search(r'early|first.stage|phase.?1|round.?1|reviews?', e['label'], re.I)]
        if not finals:
            return False
        for event in finals:
            if event.get('tentative'):
                return False
            if event.get('instant'):
                if now <= dt.datetime.fromisoformat(event['instant']): return False
            elif event.get('date'):
                if beijing_day <= dt.date.fromisoformat(event['date']): return False
            else:
                return False
    return True

def advance(c, now=NOW):
    c=dict(c); end=c.get('end_date')
    passed=final_decisions_passed(c, now)
    # If final decisions are unavailable, retain the previous conference-end fallback.
    if not passed and end:
        end_at=dt.datetime.combine(dt.date.fromisoformat(end)+dt.timedelta(days=1),dt.time(),dt.timezone(dt.timedelta(hours=-12)))
        passed=now>=end_at
    elif not passed and not end:
        passed=now.year>c['year']
    if passed:
        c['year']+=c['step'];c['end_date']='';c['events']=[]
        c['url']=url_for(c,c['year']);c['status']='next_edition'
        for key in ['last_success','checked_at','error','location']:c.pop(key,None)
    return c

def fetch(c):
    c=advance(c);year=c['year'];c['url']=url_for(c,year);c['checked_at']=NOW.isoformat()
    if c.get('location',{}).get('year')!=year:c.pop('location',None)
    try:
        req=urllib.request.Request(c['url'],headers={'User-Agent':'AcademicCalendar/1.0 (public conference dates)'})
        with urllib.request.urlopen(req,timeout=25) as response:
            html=response.read(3000000).decode('utf-8','replace'); final_url=response.url
        title=BeautifulSoup(html,'html.parser').title
        if title and re.search(r'\b20\d{2}\b',title.get_text()) and str(year) not in title.get_text():
            raise ValueError('Redirected to another edition')
        plain=BeautifulSoup(html,'html.parser').get_text(' ',strip=True)
        if str(year) not in plain: raise ValueError('Requested edition not confirmed')
        c['url']=final_url;c['events']=extract(html,c['name'])
        c['end_date']=discover_end(html,year) or c.get('end_date','')
        if not c['end_date']:
            from urllib.parse import urlsplit
            parts=urlsplit(c['url'])
            root_url=f'{parts.scheme}://{parts.netloc}/'
            if '/Conferences/' in c['url']:root_url=c['url'].rsplit('/',1)[0]
            try:
                request=urllib.request.Request(root_url,headers={'User-Agent':'AcademicCalendar/1.0 (public conference dates)'})
                with urllib.request.urlopen(request,timeout=12) as response:home=response.read(1500000).decode('utf-8','replace')
                c['end_date']=discover_end(home,year)
            except Exception:pass
        c['status']='checked' if c['events'] else 'dates_unconfirmed'
        c['last_success']=NOW.isoformat()
    except Exception as error:
        c['events']=[];c['status']='source_unavailable';c['error']=str(error)[:180]
    return c

def merge_previous(row,old):
    if old and old['year']==row['year'] and old.get('events') and not row.get('events'):
        row['events']=old['events'];row['status']='cached';row['last_success']=old.get('last_success')
    return row

def write_data(rows):
    data=dict(updated_at=NOW.isoformat(),timezone='Asia/Shanghai',conferences=rows)
    (ROOT/'conferences.json').write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
    (ROOT/'js/conference-data.js').write_text('window.CONFERENCE_DATA = '+json.dumps(data,ensure_ascii=False)+';\n')

if __name__=='__main__':
    configs=json.loads((ROOT/'conference-sources.json').read_text())
    previous=json.loads((ROOT/'conferences.json').read_text()) if (ROOT/'conferences.json').exists() else {'conferences':[]}
    prev={x['name']:x for x in previous['conferences']}
    inputs=[dict(c,events=prev[c['name']].get('events',[])) if c['name'] in prev and prev[c['name']]['year']==c['year'] else c for c in configs]
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool: rows=list(pool.map(fetch,inputs))
    rows=[merge_previous(c,prev.get(c['name'])) for c in rows]
    rows=[fetch(advance(c)) if advance(c)['year']!=c['year'] else c for c in rows]
    write_data(rows)
    for config,row in zip(configs,rows):
        config.update(year=row['year'],end_date=row.get('end_date',''))
        if config.get('location',{}).get('year')!=row['year']:config.pop('location',None)
    (ROOT/'conference-sources.json').write_text(json.dumps(configs,indent=2)+'\n')
    print('\n'.join(f"{c['name']} {c['year']}: {c['status']} ({len(c['events'])} milestones)" for c in rows))
