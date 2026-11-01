#!/usr/bin/env python3
"""Check declared record ancestry; this cannot judge semantic continuity."""
import argparse
import json
from pathlib import Path


def field(value, path):
    for part in path.split('.'):
        value = value[part]
    return value


def compare(previous, current, records_path='observations', id_key='id', preserved_path=None, added_path=None):
    before = [r[id_key] for r in field(previous, records_path)]
    after = [r[id_key] for r in field(current, records_path)]
    if any(not isinstance(x, str) for x in before + after):
        raise ValueError('Record IDs must be strings')
    old, new = set(before), set(after)
    errors = []
    if len(before) != len(old):
        errors.append('Predecessor contains duplicate IDs')
    if len(after) != len(new):
        errors.append('Current artifact contains duplicate IDs')
    for path, allowed, label in [(preserved_path, old & new, 'preserved'), (added_path, new - old, 'added')]:
        if not path:
            continue
        declared = field(current, path)
        if not isinstance(declared, list) or any(not isinstance(x, str) for x in declared):
            errors.append(f'{label} declaration is not a list of IDs')
            continue
        if len(declared) != len(set(declared)):
            errors.append(f'{label} declaration contains duplicate IDs')
        for bad in sorted(set(declared) - allowed):
            errors.append(f'{bad} is incorrectly declared {label}')
    return {'errors': errors, 'predecessor_count': len(before), 'current_count': len(after),
            'shared_ids': sorted(old & new), 'added_ids': sorted(new - old), 'absent_predecessor_ids': sorted(old - new),
            'semantic_review_required': True,
            'limits': 'Shared ID does not prove unchanged meaning. Review revisions, qualified split/merge mappings and unresolved states separately. Absent predecessor IDs may be legitimate only with supporting reconciliation.'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('previous', type=Path)
    parser.add_argument('current', type=Path)
    parser.add_argument('--records-path', default='observations', help='Dot path to record array in both inputs')
    parser.add_argument('--id-key', default='id')
    parser.add_argument('--preserved-ids-path', help='Optional dot path to a declared inherited-ID list in current')
    parser.add_argument('--added-ids-path', help='Optional dot path to a declared newly-added-ID list in current')
    args = parser.parse_args()
    result = compare(json.loads(args.previous.read_text()), json.loads(args.current.read_text()),
                     args.records_path, args.id_key, args.preserved_ids_path, args.added_ids_path)
    print(json.dumps(result, indent=2))
    raise SystemExit(bool(result['errors']))

if __name__ == '__main__':
    main()
