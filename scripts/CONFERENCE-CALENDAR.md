# Conference calendar

The homepage footer calendar covers 17 conference series. Each conference title links to that edition's official dates or CFP page. The site's existing profile, papers and photographs are unchanged.

## Local preview and publishing

Open `index.html` normally: the bundled schedule loads even under `file://`. The browser converts known instants to Beijing time (Asia/Shanghai / UTC+8), updates countdowns each second, and advances after the final acceptance notification. Unknown dates or times are never estimated. ICCV advances by two years.

Publish the local changes yourself as usual. No commit or push was performed during this edit.

## Automatic refresh after you publish

The included `conference-calendar.yml` GitHub Actions workflow checks official pages every six hours, and can also be run manually from the repository's Actions page. It requires Actions and workflow write permissions to be enabled. It commits only the three generated calendar files, never profile or publication content. Scheduled Actions can be delayed by GitHub and can be disabled on inactive repositories; this is periodic synchronization, not a guarantee of immediate official-site updates.

The live page checks the latest calendar every ten minutes, using the local JSON plus the repository's public raw JSON feed (`y66y/zhengxing.blog`, `master`). This avoids requiring a Pages rebuild for each data refresh. Change `data-feed` in the calendar section if the repository or branch changes. The bundled schedule remains available if the network fails; a stale label appears after 48 hours.

The next edition replaces the current edition once all submission rounds have passed their final acceptance notifications. Exact timestamps switch once the instant has passed; date-only notices switch on the following Beijing calendar day, without fabricating a notification time. Unknown or tentative final notices block early rollover. KDD declares two expected rounds, so its first cycle cannot prematurely hide the second. If final notices are unavailable, the conference-end fallback remains. Round and track milestones are grouped together in the table. Its URL is generated for that year; if the official site has not launched yet, the dates remain unconfirmed. Meeting end dates are read from official headers/metadata where recognized; when the date is unknown, no exact completion date is invented. A previous-year edition advances at the year boundary if its end date remained unavailable.

## Updating locally

Install `scripts/conference-requirements.txt`, run `python -m unittest discover -s scripts -p test_conferences.py`, then `python scripts/update_conferences.py`. No Git operation is performed by the Python updater.

Source definitions are in `conference-sources.json`; generated data are in `conferences.json` and `js/conference-data.js`. Official sites may change URL or layout. An empty extraction or request failure preserves same-edition cached milestones with a last-verified label. Review the source configuration if a conference remains unconfirmed. Date-only notifications retain the official calendar date and receive no fake countdown. AoE submission cutoffs are end-of-day unless an explicit clock or official UTC countdown is supplied. Tutorial, workshop, demo, and other non-main-track events are excluded.

Validation covers AoE conversion, date-only notices, official UTC countdowns, multi-round submission tables, missing years, track exclusions, edition advancement, and cache isolation. Browser checks additionally cover all 17 links, ICML's precise Beijing dates, desktop/mobile overflow, filtering and rollover.

The compact table uses one row per conference or submission round (e.g. Summer / Winter, Summer Cycle / Fall Cycle). Locations link to official sources and are tied to the edition year. Confirmed cities and venues are shown; incomplete announcements remain explicitly pending. Location metadata is cleared on rollover and must be verified for the next edition. IROS is excluded.
