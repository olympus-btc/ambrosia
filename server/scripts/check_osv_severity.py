import json
import sys

from cvss import CVSS2, CVSS3, CVSS4
from cvss.exceptions import CVSSError

SEVERITY_SCORE_THRESHOLD = 7.0

CVSS_CLASSES_BY_TYPE = {
    "CVSS_V2": CVSS2,
    "CVSS_V3": CVSS3,
    "CVSS_V4": CVSS4,
}


def highest_base_score(vulnerability):
    base_scores = []
    for severity_entry in vulnerability.get("severity", []):
        cvss_class = CVSS_CLASSES_BY_TYPE.get(severity_entry["type"])
        if cvss_class is None:
            continue
        try:
            base_scores.append(cvss_class(severity_entry["score"]).scores()[0])
        except CVSSError:
            continue

    return max(base_scores) if base_scores else None


def main():
    scan_results = json.load(sys.stdin)

    blocking_findings = []
    for scanned_source in scan_results.get("results", []):
        for package in scanned_source.get("packages", []):
            for vulnerability in package.get("vulnerabilities", []):
                base_score = highest_base_score(vulnerability)
                if base_score is None or base_score >= SEVERITY_SCORE_THRESHOLD:
                    blocking_findings.append(
                        (package["package"]["name"], vulnerability["id"], base_score)
                    )

    if not blocking_findings:
        print("No findings at or above the severity threshold.")
        return 0

    print(
        f"Found {len(blocking_findings)} finding(s) at or above severity "
        f"{SEVERITY_SCORE_THRESHOLD} (or unscored):"
    )
    for package_name, vulnerability_id, base_score in blocking_findings:
        score_label = base_score if base_score is not None else "unscored"
        print(f"  {package_name}: {vulnerability_id} (score: {score_label})")

    return 1


if __name__ == "__main__":
    sys.exit(main())
