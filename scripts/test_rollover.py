import datetime as dt
import unittest
from update_conferences import advance
UTC=dt.timezone.utc
NOW=dt.datetime(2026,12,5,12,tzinfo=UTC)

def row(events, **kw):
    return dict(name='Example',year=2027,step=1,end_date='2027-06-01',url_template='https://example.org/{year}',events=events,**kw)

class NotificationRolloverTests(unittest.TestCase):
    def test_aaai_advances_before_meeting(self):
        c=row([dict(label='Notification of final acceptance or rejection',date='2026-11-30')],location=dict(year=2027,city='Old city'))
        next_row=advance(c,NOW)
        self.assertEqual(next_row['year'],2028);self.assertEqual(next_row['events'],[])
        self.assertEqual(next_row['url'],'https://example.org/2028')
        self.assertNotIn('location',next_row)
    def test_date_only_switches_next_beijing_day(self):
        c=row([dict(label='Final Decisions',date='2026-11-30')])
        self.assertEqual(advance(c,dt.datetime(2026,11,30,15,59,tzinfo=UTC))['year'],2027)
        self.assertEqual(advance(c,dt.datetime(2026,11,30,16,0,tzinfo=UTC))['year'],2028)
    def test_instant_switches_only_after_cutoff(self):
        c=row([dict(label='Acceptance Notification',instant='2026-12-05T12:00:00+00:00')])
        self.assertEqual(advance(c,NOW)['year'],2027)
        self.assertEqual(advance(c,NOW+dt.timedelta(seconds=1))['year'],2028)
    def test_pending_second_round_prevents_rollover(self):
        c=row([dict(label='Acceptance Notification · Summer',date='2026-11-19'),dict(label='Acceptance Notification · Winter',precision='unknown')])
        self.assertEqual(advance(c,NOW)['year'],2027)
    def test_unpublished_second_cycle_prevents_rollover(self):
        c=row([dict(label='Notification · First Cycle',date='2026-11-14')],expected_rounds=2)
        self.assertEqual(advance(c,NOW)['year'],2027)
    def test_all_rounds_finished(self):
        c=row([dict(label='Acceptance Notification · Summer',date='2026-10-01'),dict(label='Acceptance Notification · Winter',date='2026-12-01')])
        self.assertEqual(advance(c,NOW)['year'],2028)
    def test_early_rejection_is_not_final_decision(self):
        c=row([dict(label='Early-Reject Notification',date='2026-10-01')])
        self.assertEqual(advance(c,NOW)['year'],2027)

if __name__=='__main__':unittest.main()
