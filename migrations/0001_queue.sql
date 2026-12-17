CREATE TABLE station (
  id INTEGER PRIMARY KEY CHECK(id=1),
  open INTEGER NOT NULL,
  version INTEGER NOT NULL,
  last_action TEXT
);
INSERT INTO station(id,open,version) VALUES (1,1,0);

CREATE TABLE requests (
  id INTEGER PRIMARY KEY,
  receipt TEXT UNIQUE NOT NULL,
  nonce TEXT UNIQUE NOT NULL,
  track TEXT NOT NULL,
  recipient TEXT NOT NULL,
  message TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending',
  hidden INTEGER NOT NULL DEFAULT 0,
  position INTEGER,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  started INTEGER,
  finished INTEGER
);
CREATE UNIQUE INDEX on_air ON requests(state) WHERE state='playing';
CREATE INDEX songs ON requests(json_extract(track, '$.key'));
CREATE INDEX by_state ON requests(state);
CREATE INDEX recent_history ON requests(updated DESC, id DESC)
  WHERE state IN ('played', 'skipped', 'rejected');
CREATE INDEX recent_broadcast ON requests(finished DESC, id DESC) WHERE state='played';
