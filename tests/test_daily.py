import importlib.util
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from datetime import date
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('daily', ROOT / 'collector' / 'daily.py')
daily = importlib.util.module_from_spec(spec)
spec.loader.exec_module(daily)


class DailyTests(unittest.TestCase):
    def test_catches_up_after_days_off_and_rechecks_recent_prices(self):
        with tempfile.TemporaryDirectory() as directory:
            database = Path(directory) / 'market.sqlite'
            with closing(sqlite3.connect(database)) as db:
                db.execute('CREATE TABLE bars(day TEXT)')
                db.execute("INSERT INTO bars VALUES ('2026-11-13')")
                db.commit()
            self.assertEqual(daily.update_start(database, date(2026, 11, 20)), date(2026, 11, 6))

    def test_first_run_collects_a_year(self):
        with tempfile.TemporaryDirectory() as directory:
            self.assertEqual(daily.update_start(Path(directory) / 'missing.sqlite', date(2026, 11, 16)), date(2025, 11, 16))

    def test_quality_report_runs_even_if_the_source_update_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            (root/'collector').mkdir()
            with patch.object(daily,'ROOT',root),patch.object(daily.time,'sleep'),patch.object(daily.subprocess,'run',side_effect=[
                SimpleNamespace(returncode=1),SimpleNamespace(returncode=1),SimpleNamespace(returncode=1),SimpleNamespace(returncode=0)]) as run:
                self.assertEqual(daily.main(),1)
                self.assertEqual(run.call_count,4)
                self.assertTrue(run.call_args_list[-1].args[0][1].endswith('audit.py'))

    def test_transient_failure_retries_and_records_success(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);(root/'collector').mkdir()
            with patch.object(daily,'ROOT',root),patch.object(daily.time,'sleep') as sleep,patch.object(daily.subprocess,'run',side_effect=[
                SimpleNamespace(returncode=1),SimpleNamespace(returncode=0),SimpleNamespace(returncode=0),
                SimpleNamespace(returncode=0)]) as run:
                self.assertEqual(daily.main(),0)
            sync_args = run.call_args_list[1].args[0]
            publish_args = run.call_args_list[2].args[0]
            self.assertEqual(publish_args[1:3], ['-m', 'research.publish'])
            self.assertEqual(sync_args[sync_args.index('--output') + 1], publish_args[publish_args.index('--snapshot') + 1])
            status=json.loads((root/'collector/daily-status.json').read_text(encoding='utf-8'))
            self.assertEqual(status['attempts'],2)
            self.assertEqual(status['state'],'success')
            self.assertEqual(status['research_exit_code'], 0)
            self.assertIsNotNone(status['last_success_at'])
            sleep.assert_called_once_with(60)

    def test_invalid_configuration_is_not_retried_and_last_success_is_preserved(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);(root/'collector').mkdir()
            path=root/'collector/daily-status.json'
            path.write_text(json.dumps({'last_success_at':'previous-success'}),encoding='utf-8')
            with patch.object(daily,'ROOT',root),patch.object(daily.time,'sleep') as sleep,patch.object(daily.subprocess,'run',side_effect=[
                SimpleNamespace(returncode=2),SimpleNamespace(returncode=0)]):
                self.assertEqual(daily.main(),2)
            sleep.assert_not_called()
            status=json.loads(path.read_text(encoding='utf-8'))
            self.assertEqual(status['last_success_at'],'previous-success')
            self.assertEqual(status['state'],'failed')

    def test_rejected_credentials_are_not_retried(self):
        self.assertFalse(daily.retryable(1,{'failure_details':[{'status_code':401}]}))
        self.assertTrue(daily.retryable(1,{'failure_details':[{'type':'ConnectError'}]}))

    def test_research_publication_failure_keeps_previous_success(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'collector').mkdir()
            status_path = root/'collector/daily-status.json'
            status_path.write_text(json.dumps({'last_success_at': 'previous-success'}), encoding='utf-8')
            with patch.object(daily, 'ROOT', root), patch.object(daily.subprocess, 'run', side_effect=[
                SimpleNamespace(returncode=0), SimpleNamespace(returncode=1), SimpleNamespace(returncode=0),
            ]) as run:
                self.assertEqual(daily.main(), 1)
            self.assertTrue(run.call_args_list[-1].args[0][1].endswith('audit.py'))
            status = json.loads(status_path.read_text(encoding='utf-8'))
            self.assertEqual(status['last_success_at'], 'previous-success')
            self.assertEqual(status['failure_type'], 'ResearchPublicationFailed')
