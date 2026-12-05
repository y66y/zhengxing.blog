(() => {
  'use strict';
  const root = document.querySelector('#conferences');
  if (!root) return;
  const body = root.querySelector('tbody');
  const search = root.querySelector('input');
  const upcomingOnly = root.querySelector('#conference-upcoming');
  const stamp = root.querySelector('.conference-updated');
  const count = root.querySelector('.conference-count');
  const empty = root.querySelector('.conference-empty');
  const fmt = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
  let data = window.CONFERENCE_DATA || {conferences:[]};
  let dayKey = '';
  let editionKey = '';
  function beijing(instant) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(instant)).map(x => [x.type,x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
  }
  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function currentEdition(row, now) {
    let c = {...row};
    const ended = c.end_date ? now >= Date.parse(c.end_date+'T23:59:59-12:00')+1000 : new Date(now).getUTCFullYear()>c.year;
    if (ended) {
      c.year += c.step || 1;
      while(c.year < new Date(now).getUTCFullYear()) c.year += c.step || 1;
      c.url = c.url_template.replace('{year}',c.year).replace('{short}',String(c.year).slice(-2));
      c.events=[]; c.status='next_edition'; c.end_date='';
    }
    return c;
  }
  function pendingOrFuture(event, now) {
    if (event.instant) return Date.parse(event.instant)>now;
    // Without a cutoff/time zone, do not pretend a calendar date is a precise instant.
    return !event.date || event.date>=beijing(now).slice(0,10);
  }
  function render() {
    const now=Date.now(); body.replaceChildren();
    const term=search.value.trim().toLowerCase();
    const conferences=data.conferences.map(c=>currentEdition(c,now));
    let visible=0;
    conferences.forEach(c=>{
      if (!/^https:\/\//.test(c.url)) return;
      if (!`${c.name} ${c.year}`.toLowerCase().includes(term) && !(c.name==='NeurIPS' && term==='nips')) return;
      const events=(c.events||[]).filter(e=>!upcomingOnly.checked || pendingOrFuture(e,now));
      if (upcomingOnly.checked && c.events?.length && !events.length) return;
      visible++;
      const tr=element('tr');
      const name=element('th','conference-name'); name.scope='row';
      const link=element('a','conference-link',`${c.name} ${c.year}`);
      link.href=c.url; link.target='_blank'; link.rel='noopener noreferrer';
      link.setAttribute('aria-label',`${c.name} ${c.year} official dates (opens in a new tab)`);
      link.append(element('span','conference-arrow','↗')); name.append(link);
      name.append(element('span','conference-source','Official website'));
      if(c.end_date) name.append(element('span','conference-end',`Conference ends ${c.end_date}`));
      const stale=c.status==='cached'||(c.last_success && now-Date.parse(c.last_success)>48*3600000);
      if(stale) name.append(element('span','conference-cached',`Last verified ${beijing(c.last_success||data.updated_at).slice(0,10)}`));
      const td=element('td','conference-events');
      if(!events.length) {
        td.append(element('p','conference-pending',c.status==='next_edition'?'Next edition · schedule awaiting confirmation':c.status==='source_unavailable'?'Official schedule could not be retrieved':'Main-track dates awaiting confirmation'));
        td.append(element('span','conference-date-note','Open the conference link for the latest announcement.'));
      }
      events.forEach(e=>{
        const item=element('div','conference-event');
        const label=element('span','conference-label',e.label+(e.tentative?' (tentative)':''));
        const date=element('div','conference-date');
        if(e.instant) {
          const time=element('time','',beijing(e.instant)); time.dateTime=e.instant;
          time.title=`Official: ${e.original}`; date.append(time);
          const timer=element('span','conference-timer'); timer.dataset.deadline=e.instant; date.append(timer);
        } else if(e.date) {
          const time=element('span','',e.date); time.title=`Official date: ${e.original}`; date.append(time);
          date.append(element('span','conference-date-note','Official date · time / zone unconfirmed'));
        } else {
          date.append(element('span','conference-tba','To be announced'));
          if(e.original && !/^(TBA|TBD)$/i.test(e.original)) date.title=e.original;
        }
        item.append(label,date);td.append(item);
      });
      if(c.name==='KDD' && (c.events||[]).some(e=>e.label.includes('First Cycle')))
        td.append(element('p','conference-date-note','Second-cycle dates: awaiting the official announcement.'));
      tr.append(name,td);body.append(tr);
    });
    count.textContent=`${visible} / ${conferences.length} conferences`;
    empty.hidden=visible>0;
    stamp.textContent=data.updated_at?`Schedule checked ${beijing(data.updated_at)} Beijing time`:'';
    if(data.updated_at && now-Date.parse(data.updated_at)>48*3600000) stamp.textContent+=' · saved schedule; check official links for changes';
    tick();
  }
  function tick() {
    const now=Date.now();
    root.querySelectorAll('[data-deadline]').forEach(timer=>{
      const seconds=Math.max(0,Math.floor((Date.parse(timer.dataset.deadline)-now)/1000));
      const done=Date.parse(timer.dataset.deadline)<=now;
      timer.classList.toggle('is-past',done);
      timer.classList.toggle('is-soon',!done&&seconds<7*86400);
      const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),mins=Math.floor(seconds%3600/60),secs=seconds%60;
      if(done && upcomingOnly.checked) setTimeout(render,0);
      timer.textContent=done?'Closed':`${days}d ${String(hours).padStart(2,'0')}:${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
    });
  }
  async function refresh() {
    if(location.protocol==='file:') return;
    // Raw repository data updates independently of the static Pages build.
    const sources=['conferences.json',root.dataset.feed].filter(Boolean);
    const responses=await Promise.allSettled(sources.map(async url=>{
      const response=await fetch(`${url}?t=${Math.floor(Date.now()/600000)}`,{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!response.ok) throw new Error('Unavailable');
      const fresh=await response.json();
      if(!Array.isArray(fresh.conferences)||fresh.conferences.length!==18||!Number.isFinite(Date.parse(fresh.updated_at)))throw new Error('Invalid calendar');
      return fresh;
    }));
    for(const result of responses) if(result.status==='fulfilled'&&Date.parse(result.value.updated_at)>Date.parse(data.updated_at||0))data=result.value;
    render();
  }
  search.addEventListener('input',render); upcomingOnly.addEventListener('change',render);
  render(); refresh();
  setInterval(()=>{const now=Date.now();const d=beijing(now).slice(0,10);const editions=data.conferences.map(c=>currentEdition(c,now).year).join(',');if(d!==dayKey||editions!==editionKey){dayKey=d;editionKey=editions;render();}else tick();},1000);
  setInterval(refresh,10*60*1000);
})();
