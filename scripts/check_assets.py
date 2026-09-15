"""Check prepared website assets without the parent research checkout or dependencies."""

import csv
import hashlib
import json
from collections import Counter
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    manifest = json.loads((root / "assets/manifest.json").read_text())
    for item in manifest["files"]:
        path = (root / item["path"]).resolve()
        assert root in path.parents, f"Asset escapes website: {path}"
        content = path.read_bytes()
        assert len(content) == item["bytes"] > 0, f"Size mismatch: {path}"
        assert hashlib.sha256(content).hexdigest() == item["sha256"], path

    with (root / "assets/data/aloha_results.csv").open(newline="") as stream:
        rows = list(csv.DictReader(stream))
    methods = {"naive_async": 16, "rtc": 17, "a2c2": 18, "nudge": 21}
    assert len(rows) == len({row["trial"] for row in rows}) == 120
    assert Counter(row["method"] for row in rows) == dict.fromkeys(methods, 30)
    slots = {(row["method"], row["pose"], row["repetition"]) for row in rows}
    assert len(slots) == 120, "Repeated physical trial slot"
    for method, successes in methods.items():
        assert sum(int(row["success"]) for row in rows if row["method"] == method) == successes
    provenance = json.loads((root / "assets/data/aloha_results_provenance.json").read_text())
    assert provenance["valid_trials"] == 120
    print(f"PASS: {len(manifest['files'])} asset hashes; 120 unique physical trials; paper success counts.")


if __name__ == "__main__":
    main()
