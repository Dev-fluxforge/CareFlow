import csv
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
ASSETS_DIR = ROOT / "src" / "assets" / "data"
SEED_SCRIPT = ROOT / "pipeline" / "demo_only" / "seed_raw_data.py"


class CareFlowPipelineIntegrityTests(unittest.TestCase):
    def test_official_raw_csvs_present_with_exact_row_counts(self) -> None:
        expected_counts = {
            "country.csv": 32,
            "date.csv": 28,
            "health_system.csv": 212,
            "fact_health_performance.csv": 5936,
            "workforce.csv": 1484,
        }
        for filename, expected_rows in expected_counts.items():
            path = RAW_DIR / filename
            self.assertTrue(path.exists(), f"Missing official dataset file: {path}")
            with path.open("r", encoding="utf-8-sig", newline="") as handle:
                rows = list(csv.DictReader(handle))
            self.assertEqual(
                len(rows),
                expected_rows,
                f"Expected {expected_rows} rows in {filename}, found {len(rows)}",
            )

    def test_raw_csvs_are_not_demo_seed_output(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            subprocess.run(
                [sys.executable, str(SEED_SCRIPT)],
                cwd=tmpdir,
                check=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            seed_country = (Path(tmpdir) / "data" / "raw" / "country.csv").read_bytes()
            real_country = (RAW_DIR / "country.csv").read_bytes()
            self.assertNotEqual(
                real_country,
                seed_country,
                "data/raw/country.csv matches demo_only/seed_raw_data.py output!",
            )
            seed_perf = Path(tmpdir) / "data" / "raw" / "health_performance.csv"
            self.assertTrue(seed_perf.exists())
            real_perf = (RAW_DIR / "fact_health_performance.csv").read_bytes()
            self.assertNotEqual(real_perf, seed_perf.read_bytes())

    def test_overview_json_matches_official_computed_benchmarks(self) -> None:
        raw_text = (ASSETS_DIR / "overview.json").read_text(encoding="utf-8")
        for forbidden in (
            "burnout_index_10",
            "inpatient_admissions",
            "elective_wait_list",
            "Thames Valley",
            "South East Coast",
        ):
            self.assertNotIn(forbidden, raw_text, f"Found stale token '{forbidden}' in overview.json")

        data = json.loads(raw_text)
        h = data["headline"]
        self.assertEqual(h["total_regions"], 212)
        self.assertEqual(h["total_countries"], 32)
        self.assertEqual(h["uk_region_count"], 12)
        self.assertEqual(h["uk_elective_waits_2019_weeks"], 7.8)
        self.assertEqual(h["uk_elective_waits_2024_weeks"], 15.49)
        self.assertEqual(h["uk_elective_wait_change_pct"], 98.7)
        self.assertEqual(h["uk_recovery_rank"], 1)
        self.assertEqual(h["uk_best_region_id"], "GBR-R06")
        self.assertEqual(h["uk_best_alos_days"], 6.15)
        self.assertEqual(h["uk_worst_region_id"], "GBR-R09")
        self.assertEqual(h["uk_avg_alos_days"], 7.0)
        self.assertEqual(h["uk_readmission_30d_pct"], 12.85)
        self.assertEqual(h["uk_vacancy_rate_pct"], 13.59)
        self.assertEqual(h["seeded_what_if"]["region_id"], "GBR-R09")
        self.assertEqual(h["seeded_what_if"]["peer_best_id"], "GBR-R06")
        self.assertEqual(len(data["regions"]), 212)

    def test_forecasts_json_is_non_seasonal(self) -> None:
        forecasts = json.loads((ASSETS_DIR / "forecasts.json").read_text(encoding="utf-8"))
        self.assertEqual(len(forecasts), 212)
        for region_id, entry in forecasts.items():
            self.assertIs(
                entry["seasonal_adjustment"],
                False,
                f"Expected seasonal_adjustment=False for {region_id}",
            )
            self.assertEqual(entry["next_quarter"]["date_id"], "2025 Q1")

    def test_workforce_json_uses_0_to_100_burnout_and_empirical_cutoffs(self) -> None:
        workforce = json.loads((ASSETS_DIR / "workforce.json").read_text(encoding="utf-8"))
        self.assertEqual(workforce["thresholds"]["scale"], "0-100")
        self.assertGreater(workforce["thresholds"]["burnout_p50"], 40.0)
        self.assertGreater(
            workforce["thresholds"]["burnout_p75"],
            workforce["thresholds"]["burnout_p50"],
        )
        self.assertEqual(workforce["correlation"]["same_year_pair_count"], 1484)
        self.assertEqual(workforce["correlation"]["pair_count"], 1272)
        self.assertGreater(workforce["correlation"]["pearson_r_same_year"], 0.5)
        self.assertGreater(workforce["correlation"]["pearson_r_lagged_burnout_to_vacancy"], 0.3)

    def test_evidence_json_covers_all_seven_analytical_areas(self) -> None:
        evidence = json.loads((ASSETS_DIR / "evidence.json").read_text(encoding="utf-8"))
        self.assertEqual(evidence["burnout_yearly"]["peak_year"], 2022)
        self.assertEqual(evidence["ed_quarters"]["lowest_quarter"]["year_quarter"], "2022 Q3")
        self.assertEqual(evidence["ed_quarters"]["steepest_drop_quarter"]["year_quarter"], "2021 Q4")
        self.assertAlmostEqual(evidence["icu_pandemic"]["global_pre_pandemic_pct"], 72.31, places=2)
        self.assertAlmostEqual(evidence["icu_pandemic"]["global_acute_pandemic_pct"], 81.81, places=2)
        self.assertEqual(len(evidence["uk_vs_eu_yearly"]), 7)
        self.assertEqual(evidence["burnout_vacancy_relationship"]["same_year_n"], 1484)
        self.assertEqual(evidence["burnout_vacancy_relationship"]["lagged_1yr_n"], 1272)
        self.assertLess(
            abs(evidence["post_2022_burnout"]["uk_change"]),
            abs(evidence["post_2022_burnout"]["other_high_income_change"]),
        )


if __name__ == "__main__":
    unittest.main()
