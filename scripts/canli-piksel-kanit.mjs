// Ayrı süreçlerden gelen aynı özet yalnız baytların tamamı da eşitse
// ortak kimlik alır. Bir dosyayı yeniden açma da aynı denetimi yapar.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { zstdCompressSync, zstdDecompressSync } from 'node:zlib'

export function sharedProof(path, version, replay, maximum = 560_000_000) {
  const db = new DatabaseSync(path, { timeout: 30_000 })
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    PRAGMA cache_size=-16000;
    CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY CHECK(id=1), version TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, hash BLOB NOT NULL UNIQUE, recipe TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS recent(seq INTEGER PRIMARY KEY, item INTEGER UNIQUE NOT NULL REFERENCES items(id), bytes BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS budget(id INTEGER PRIMARY KEY CHECK(id=1), used INTEGER NOT NULL);
    INSERT OR IGNORE INTO budget VALUES(1,0);
    CREATE TRIGGER IF NOT EXISTS plus AFTER INSERT ON recent BEGIN
      UPDATE budget SET used = used + length(new.bytes) WHERE id = 1;
    END;
    CREATE TRIGGER IF NOT EXISTS minus AFTER DELETE ON recent BEGIN
      UPDATE budget SET used = used - length(old.bytes) WHERE id = 1;
    END;
  `)
  db.prepare('INSERT OR IGNORE INTO config VALUES(1,?)').run(version)
  assert.equal(db.prepare('SELECT version FROM config').get().version, version, 'Kanıt kataloğu sürümü farklı.')
  const find = db.prepare('SELECT items.id, recipe, bytes FROM items LEFT JOIN recent ON item=items.id WHERE hash=?')
  const add = db.prepare('INSERT INTO items(hash,recipe) VALUES(?,?) ON CONFLICT(hash) DO NOTHING RETURNING id')
  const put = db.prepare('INSERT OR IGNORE INTO recent(item,bytes) VALUES (?,?)')
  const used = db.prepare('SELECT used FROM budget')
  const evict = db.prepare('DELETE FROM recent WHERE seq IN (SELECT seq FROM recent ORDER BY seq LIMIT 128)')
  const stats = { new: 0, reused: 0, repainted: 0 }
  function remember(id, bytes) {
    if (!maximum) return
    const compact = zstdCompressSync(bytes)
    if (compact.length > maximum) return
    db.exec('BEGIN IMMEDIATE')
    try {
      put.run(id, compact)
      while (used.get().used > maximum) evict.run()
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  async function check(hash, bytes, representative) {
    const key = Buffer.from(hash, 'hex')
    let row = find.get(key)
    if (!row) {
      const created = add.get(key, JSON.stringify(representative))
      if (created) {
        remember(created.id, bytes)
        stats.new++
        return created.id
      }
      // Başka bir süreç aramadan sonra ilk tarifi kaydetti.
      row = find.get(key)
    }
    assert(row)
    const previous = row.bytes ? zstdDecompressSync(row.bytes) : await replay(JSON.parse(row.recipe))
    assert(previous.equals(bytes), 'Parçalar arası eşleşmede aynı özet farklı RGBA verdi.')
    stats.reused++
    if (!row.bytes) {
      stats.repainted++
      remember(row.id, bytes)
    }
    return row.id
  }
  return { check, stats, close: () => db.close() }
}
