"""Strict India location filter (avoids naive 'India' substring false positives like Indiana or Punjab-Pakistan)."""
from __future__ import annotations

import re

INDIAN_CITIES: dict[str, tuple[str, str, str]] = {
    "bengaluru": ("Bengaluru", "Karnataka", "29"),
    "bangalore": ("Bengaluru", "Karnataka", "29"),
    "blr": ("Bengaluru", "Karnataka", "29"),
    "mumbai": ("Mumbai", "Maharashtra", "27"),
    "bombay": ("Mumbai", "Maharashtra", "27"),
    "navi mumbai": ("Mumbai", "Maharashtra", "27"),
    "pune": ("Pune", "Maharashtra", "27"),
    "hyderabad": ("Hyderabad", "Telangana", "36"),
    "hyd": ("Hyderabad", "Telangana", "36"),
    "secunderabad": ("Hyderabad", "Telangana", "36"),
    "delhi": ("New Delhi", "Delhi", "07"),
    "new delhi": ("New Delhi", "Delhi", "07"),
    "delhi ncr": ("Delhi NCR", "Delhi", "07"),
    "gurugram": ("Gurugram", "Haryana", "06"),
    "gurgaon": ("Gurugram", "Haryana", "06"),
    "noida": ("Noida", "Uttar Pradesh", "09"),
    "chennai": ("Chennai", "Tamil Nadu", "33"),
    "madras": ("Chennai", "Tamil Nadu", "33"),
    "kolkata": ("Kolkata", "West Bengal", "19"),
    "calcutta": ("Kolkata", "West Bengal", "19"),
    "ahmedabad": ("Ahmedabad", "Gujarat", "24"),
    "vadodara": ("Vadodara", "Gujarat", "24"),
    "baroda": ("Vadodara", "Gujarat", "24"),
    "mysuru": ("Mysuru", "Karnataka", "29"),
    "mysore": ("Mysuru", "Karnataka", "29"),
    "jaipur": ("Jaipur", "Rajasthan", "08"),
    "kochi": ("Kochi", "Kerala", "32"),
    "cochin": ("Kochi", "Kerala", "32"),
    "indore": ("Indore", "Madhya Pradesh", "23"),
    "chandigarh": ("Chandigarh", "Chandigarh", "04"),
    "coimbatore": ("Coimbatore", "Tamil Nadu", "33"),
    "patna": ("Patna", "Bihar", "10"),
    "bhagalpur": ("Bhagalpur", "Bihar", "10"),
    "bhubaneswar": ("Bhubaneswar", "Odisha", "21"),
    "lucknow": ("Lucknow", "Uttar Pradesh", "09"),
    "nagpur": ("Nagpur", "Maharashtra", "27"),
    "surat": ("Surat", "Gujarat", "24"),
    "trivandrum": ("Thiruvananthapuram", "Kerala", "32"),
    "thiruvananthapuram": ("Thiruvananthapuram", "Kerala", "32"),
    "vizag": ("Visakhapatnam", "Andhra Pradesh", "37"),
    "visakhapatnam": ("Visakhapatnam", "Andhra Pradesh", "37"),
}

FALSE_POSITIVE_PATTERNS = re.compile(
    r"\b(indiana|indianapolis|pakistan|lahore|karachi|islamabad|british indian ocean|usa|united states|canada|uk)\b",
    re.IGNORECASE,
)

INDIA_TOKEN = re.compile(r"(?<![a-z])(india|bharat)(?![a-z])", re.IGNORECASE)


def match_india_location(raw_location: str, country_code: str | None = None) -> dict[str, str] | None:
    text = (raw_location or "").strip()
    cc = (country_code or "").strip().upper()

    if cc in ("IN", "IND"):
        city_match = _extract_city(text)
        return city_match or {"city": text.split(",")[0].strip() or "India", "state": "", "state_code": "00", "country": "IN"}

    if cc and cc not in ("IN", "IND"):
        return None

    if not text:
        return None

    # Reject explicit foreign false positives (e.g. "Indianapolis, Indiana" or "Punjab, Pakistan")
    if FALSE_POSITIVE_PATTERNS.search(text):
        return None

    city_match = _extract_city(text)
    if city_match:
        return city_match

    if INDIA_TOKEN.search(text):
        return {"city": "Remote" if "remote" in text.lower() else "India", "state": "", "state_code": "00", "country": "IN"}

    return None


def _extract_city(text: str) -> dict[str, str] | None:
    lower = text.lower()
    for alias, (canonical, state, state_code) in INDIAN_CITIES.items():
        if re.search(rf"(?<![a-z]){re.escape(alias)}(?![a-z])", lower):
            return {"city": canonical, "state": state, "state_code": state_code, "country": "IN"}
    return None
