# Stands in for Cloudflare's D1 when testing locally: runs SQL sent one JSON line at a time. Used by site/local.js.
import json, sqlite3, sys
db = sqlite3.connect(sys.argv[1], isolation_level=None)
db.execute('PRAGMA foreign_keys = ON')
db.row_factory = sqlite3.Row
for line in sys.stdin:
    q = json.loads(line)
    try:
        if 'script' in q:
            db.executescript(q['script']); out = []
        else:
            db.execute('BEGIN'); out = []
            for sql, args in q['run']:
                before = db.total_changes
                rows = [dict(r) for r in db.execute(sql, args).fetchall()]
                changes = db.execute('SELECT changes()').fetchone()[0] if db.total_changes != before else 0
                out.append({'results': rows, 'success': True, 'meta': {'changes': changes}})
            db.execute('COMMIT')
        print(json.dumps({'ok': out}), flush=True)
    except Exception as e:
        if db.in_transaction: db.execute('ROLLBACK')
        print(json.dumps({'err': str(e)}), flush=True)
