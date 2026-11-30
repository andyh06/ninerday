"""Export identifiers only, so the live feed cannot reintroduce held-out occurrences."""
import json
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
splits = json.loads((root / 'data/split_manifest.json').read_text())
excluded = {r['event_id'] for r in splits if r['split'] == 'test'}
events = json.loads((root / 'data/d3_events.json').read_text())
keys = excluded | {e['duplicate_key'] for e in events if e['id'] in excluded and e.get('duplicate_key')}
assert excluded and all(re.fullmatch(r'[0-9a-f]{64}', key) for key in keys)
print('insert into public.d5_live_exclusions(hash) values ' +
      ','.join("('" + key + "')" for key in sorted(keys)) + ' on conflict do nothing;')
