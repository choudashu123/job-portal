from __future__ import annotations

import unittest

from importer.adapters import (
    build_source_endpoint,
    parse_ashby,
    parse_greenhouse,
    parse_keka,
    parse_lever,
    parse_schema_org_html,
    parse_smartrecruiters,
    parse_workable,
)
from importer.cleaner import is_demo_or_test_job, sanitize_and_strip_pii
from importer.dedupe import dedupe_jobs
from importer.india_filter import match_india_location
from importer.ssrf import is_ip_blocked, validate_public_https_url


class ImporterTests(unittest.TestCase):
    def test_india_filter_rejects_false_positives(self):
        self.assertIsNone(match_india_location("Indianapolis, Indiana"))
        self.assertIsNone(match_india_location("Lahore, Punjab, Pakistan"))
        self.assertIsNone(match_india_location("San Francisco, CA", country_code="US"))
        self.assertEqual(match_india_location("Bangalore, KA")["city"], "Bengaluru")
        self.assertEqual(match_india_location("BLR")["city"], "Bengaluru")
        self.assertEqual(match_india_location("HYD, IN")["city"], "Hyderabad")
        self.assertEqual(match_india_location("Madras")["city"], "Chennai")
        self.assertEqual(match_india_location("Cochin")["city"], "Kochi")
        self.assertEqual(match_india_location("Vadodara")["state_code"], "24")
        self.assertEqual(match_india_location("Gurgaon, Haryana")["city"], "Gurugram")
        self.assertEqual(match_india_location("Bhagalpur, Bihar")["state_code"], "10")

    def test_dpdp_cleaner_strips_recruiter_pii_and_scripts(self):
        cleaned_html, plain = sanitize_and_strip_pii(
            '<p onclick="evil()">Call Priya at +91 98765 43210 or hr@acme.in</p>'
            '<a href="javascript:alert(1)">Bad link</a>'
            '<a href="https://acme.in/roles">Good link</a>'
            '<svg><script>alert(1)</script></svg>'
            '<img src=x onerror=alert(1)>'
        )
        self.assertNotIn("98765", plain)
        self.assertNotIn("hr@acme.in", plain)
        self.assertNotIn("<script", cleaned_html.lower())
        self.assertNotIn("<svg", cleaned_html.lower())
        self.assertNotIn("javascript:", cleaned_html.lower())
        self.assertNotIn("onerror", cleaned_html.lower())
        self.assertNotIn("onclick", cleaned_html.lower())
        self.assertIn('href="https://acme.in/roles"', cleaned_html)
        self.assertTrue(is_demo_or_test_job("QA Test Posting - Do Not Apply", "ignore"))

    def test_ssrf_blocks_private_and_metadata_targets(self):
        self.assertTrue(is_ip_blocked("127.0.0.1"))
        self.assertTrue(is_ip_blocked("169.254.169.254"))
        self.assertTrue(is_ip_blocked("10.0.0.2"))
        self.assertTrue(is_ip_blocked("::ffff:127.0.0.1"))
        self.assertFalse(is_ip_blocked("8.8.8.8"))
        with self.assertRaises(ValueError):
            validate_public_https_url("http://boards-api.greenhouse.io/v1/boards/x/jobs", resolve_dns=False)
        with self.assertRaises(ValueError):
            validate_public_https_url("https://169.254.169.254/latest/meta-data/", resolve_dns=False)

    def test_recruitee_unauthenticated_blocked(self):
        with self.assertRaises(ValueError):
            build_source_endpoint({"source_type": "recruitee", "board_token": "acme"})

    def test_adapters_and_dedupe_precedence(self):
        gh_jobs = parse_greenhouse(
            "Acme",
            {
                "jobs": [
                    {
                        "id": 101,
                        "title": "Backend Engineer",
                        "location": {"name": "Bangalore, India"},
                        "content": "<p>Contact hr@acme.in</p>",
                        "absolute_url": "https://boards.greenhouse.io/acme/jobs/101",
                    },
                    {
                        "id": 102,
                        "title": "US Engineer",
                        "location": {"name": "Indianapolis, Indiana"},
                        "content": "<p>US role</p>",
                        "absolute_url": "https://boards.greenhouse.io/acme/jobs/102",
                    },
                ]
            },
        )
        self.assertEqual(len(gh_jobs), 1)
        self.assertNotIn("hr@acme.in", gh_jobs[0].description_text)

        schema_jobs = parse_schema_org_html(
            "Acme",
            "https://acme.in/careers",
            '<script type="application/ld+json">{"@type":"JobPosting","title":"Backend Engineer","description":"<p>Go</p>","url":"https://acme.in/jobs/be","jobLocation":{"address":{"addressLocality":"Bengaluru","addressCountry":"IN"}}}</script>',
        )
        self.assertEqual(len(schema_jobs), 1)

        deduped = dedupe_jobs(schema_jobs + gh_jobs)
        self.assertEqual(len(deduped), 1)
        self.assertEqual(deduped[0].source_type, "greenhouse")

        lever_jobs = parse_lever(
            "Acme",
            [{"id": "lv-1", "text": "SRE", "categories": {"location": "Pune"}, "description": "<p>K8s</p>", "hostedUrl": "https://jobs.lever.co/acme/lv-1"}],
        )
        self.assertEqual(len(lever_jobs), 1)

        ashby_jobs = parse_ashby(
            "Acme",
            {"jobs": [{"id": "as-1", "title": "Designer", "location": "Hyderabad, India", "descriptionPlain": "Figma", "jobUrl": "https://jobs.ashbyhq.com/acme/as-1"}]},
        )
        self.assertEqual(len(ashby_jobs), 1)

        workable_jobs = parse_workable(
            "Acme",
            {"jobs": [{"shortcode": "WK1", "title": "DevOps", "city": "Pune", "country_code": "IN", "description": "<p>Terraform</p>", "url": "https://apply.workable.com/acme/j/WK1"}]},
        )
        self.assertEqual(len(workable_jobs), 1)

        keka_jobs = parse_keka(
            "Acme",
            {"data": [{"id": "kk-1", "title": "QA Engineer", "location": "Bengaluru", "description": "<p>Pytest</p>", "applyUrl": "https://acme.keka.com/careers/jobdetails/kk-1"}]},
        )
        self.assertEqual(len(keka_jobs), 1)

    def test_smartrecruiters_uses_public_apply_url_and_isolates_bad_urls(self):
        sr_jobs = parse_smartrecruiters(
            "Acme India",
            {
                "content": [
                    {
                        "id": "9988",
                        "name": "Platform Engineer",
                        "ref": "https://api.smartrecruiters.com/v1/companies/acme/postings/9988",
                        "location": {"city": "Bengaluru", "country": "IN"},
                    }
                ]
            },
        )
        self.assertEqual(len(sr_jobs), 1)
        self.assertEqual(sr_jobs[0].apply_url, "https://jobs.smartrecruiters.com/acme-india/9988")

        gh_jobs = parse_greenhouse(
            "Acme",
            {
                "jobs": [
                    {
                        "id": 1,
                        "title": "Bad URL Role",
                        "location": {"name": "Bengaluru, India"},
                        "content": "<p>Test</p>",
                        "absolute_url": "http://169.254.169.254/latest/meta-data/",
                    },
                    {
                        "id": 2,
                        "title": "Good Role",
                        "location": {"name": "HYD, India"},
                        "content": "<p>Valid role</p>",
                        "absolute_url": "https://boards.greenhouse.io/acme/jobs/2",
                    },
                ]
            },
        )
        self.assertEqual(len(gh_jobs), 1)
        self.assertEqual(gh_jobs[0].title, "Good Role")
        self.assertEqual(gh_jobs[0].primary_city, "Hyderabad")


if __name__ == "__main__":
    unittest.main()
