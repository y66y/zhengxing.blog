import datetime as dt
import unittest
from test_rollover import NotificationRolloverTests
from update_conferences import convert, extract, advance, merge_previous, discover_end

class ConferenceTests(unittest.TestCase):
    def test_aoe_to_beijing_crosses_date(self):
        event=convert("Jan 14 '27 (Anywhere on Earth)",'','Abstract submission deadline')
        result=dt.datetime.fromisoformat(event['instant']).astimezone(dt.timezone(dt.timedelta(hours=8)))
        self.assertEqual(result.strftime('%Y-%m-%d %H:%M'),'2027-01-15 19:59')
    def test_date_only_notification_is_not_midnight(self):
        event=convert("May 03 '27",'','Final Decisions',True)
        self.assertEqual(event['date'],'2027-05-03');self.assertNotIn('instant',event)
    def test_utc_countdown_has_priority(self):
        event=convert("Jan 22 '27",'var x = "2027/01/23 11:59:59 UTC";','Paper deadline')
        self.assertEqual(event['instant'],'2027-01-23T11:59:59+00:00')
    def test_missing_year_is_not_guessed_from_next_event(self):
        events=extract('<h3>Fall Cycle</h3><p>Wed, 2 December: Final author notification</p><p>Tue, 5 January 2027: Major Revision resubmission</p>','NDSS')
        self.assertNotIn('date',events[0]);self.assertEqual(events[0]['precision'],'unknown')
    def test_workshop_rows_excluded(self):
        html='<table><tr><td colspan="5">Paper Submissions</td></tr><tr><td>Abstract Deadline</td><td>Jan 14, 2027 AoE</td></tr><tr><td colspan="5">Workshops</td></tr><tr><td>Submission Deadline</td><td>Mar 1, 2027 AoE</td></tr></table>'
        self.assertEqual(len(extract(html)),1)
    def test_two_rounds_preserved(self):
        html='<table><tr><th>Milestone</th><th>Summer</th><th>Winter</th></tr><tr><td>Paper Submission</td><td>August 1, 2026 23:59 AoE</td><td>TBD</td></tr></table>'
        events=extract(html)
        self.assertEqual(len(events),2);self.assertIn('Winter',events[1]['label']);self.assertEqual(events[1]['precision'],'unknown')
    def test_rollover_end_of_aoe_day_and_biennial(self):
        c=dict(year=2027,step=2,end_date='2027-10-07',url_template='https://example.org/{year}')
        self.assertEqual(advance(c,dt.datetime(2027,10,8,11,tzinfo=dt.timezone.utc))['year'],2027)
        result=advance(c,dt.datetime(2027,10,8,12,tzinfo=dt.timezone.utc))
        self.assertEqual(result['year'],2029);self.assertEqual(result['end_date'],'')
    def test_cache_never_crosses_edition(self):
        old=dict(year=2026,events=[dict(label='old')],last_success='2026-01-01')
        row=dict(year=2027,events=[],status='source_unavailable')
        self.assertEqual(merge_previous(row,old)['events'],[])
        row['year']=2026
        self.assertEqual(merge_previous(row,old)['status'],'cached')
    def test_conference_range_not_submission_dates(self):
        html='<h1>Conference 2027</h1><p>August 1–5, 2027</p><h2>Important Dates</h2><p>December 1–9, 2027</p>'
        self.assertEqual(discover_end(html,2027),'2027-08-05')

if __name__=='__main__':unittest.main()
