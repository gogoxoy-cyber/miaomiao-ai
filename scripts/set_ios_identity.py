#!/usr/bin/env python3
"""Update MiaomiaoAI Bundle ID and Apple Team ID in ios/project.yml before xcodegen."""

import argparse
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
PROJECT_YML = ROOT / "ios" / "project.yml"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--bundle-id", default="")
    parser.add_argument("--team-id", default="")
    args = parser.parse_args()

    text = PROJECT_YML.read_text(encoding="utf-8")
    if args.bundle_id.strip():
        bid = args.bundle_id.strip()
        text = re.sub(r"PRODUCT_BUNDLE_IDENTIFIER:\s*\S+", f"PRODUCT_BUNDLE_IDENTIFIER: {bid}", text)

    if args.team_id.strip():
        tid = args.team_id.strip()
        if "DEVELOPMENT_TEAM:" in text:
            text = re.sub(r"DEVELOPMENT_TEAM:\s*\S+", f"DEVELOPMENT_TEAM: {tid}", text)
        else:
            text = text.replace(
                "CODE_SIGN_STYLE: Automatic",
                f"CODE_SIGN_STYLE: Automatic\n        DEVELOPMENT_TEAM: {tid}",
            )

    PROJECT_YML.write_text(text, encoding="utf-8")
    print("Updated MiaomiaoAI project.yml identity successfully.")


if __name__ == "__main__":
    main()
