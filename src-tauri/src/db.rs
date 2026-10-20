use chrono::NaiveDate;
use rusqlite::Connection;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// The seeded categories from issue #1. Tithing carries `is_tithing = 1`, so a
/// rename keeps the tithing block working.
const SEED: &str = "
    INSERT INTO categories (name, kind, default_envelope, icon, position) VALUES
        ('Groceries', 'spending', 'need', 'shopping-cart', 1),
        ('Home', 'spending', 'need', 'house', 2),
        ('Utilities', 'spending', 'need', 'zap', 3),
        ('Transport', 'spending', 'need', 'fuel', 4),
        ('Health', 'spending', 'need', 'cross', 5),
        ('Snacks', 'spending', 'want', 'cookie', 6),
        ('Eating out', 'spending', 'want', 'utensils', 7),
        ('Coffee', 'spending', 'want', 'coffee', 8),
        ('Shopping', 'spending', 'want', 'shopping-bag', 9),
        ('Subscriptions', 'spending', 'want', 'repeat', 10),
        ('Entertainment', 'spending', 'want', 'clapperboard', 11),
        ('Gifts', 'spending', 'want', 'gift', 12),
        ('Repairs', 'spending', 'surprise', 'wrench', 13),
        ('Savings', 'spending', 'saving', 'piggy-bank', 14),
        ('Tithing', 'spending', 'need', 'hand-heart', 15);
    UPDATE categories SET is_tithing = 1 WHERE name = 'Tithing';
    INSERT INTO categories (name, kind, default_envelope, icon, position) VALUES
        ('Salary', 'income', NULL, 'banknote', 1),
        ('Side income', 'income', NULL, 'briefcase', 2),
        ('Gift received', 'income', NULL, 'gift', 3);
";

const MIGRATION_1: &str = concat!(
    "CREATE TABLE categories (",
    "
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('spending', 'income')),
        default_envelope TEXT CHECK (default_envelope IN ('need', 'want', 'saving', 'surprise')),
        icon TEXT NOT NULL,
        position INTEGER NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0,
        is_tithing INTEGER NOT NULL DEFAULT 0,
        CHECK (
            (kind = 'income' AND default_envelope IS NULL)
            OR (kind = 'spending' AND default_envelope IS NOT NULL)
        )
    );
    CREATE UNIQUE INDEX categories_name_kind ON categories (name, kind);

    CREATE TABLE entries (
        id INTEGER PRIMARY KEY,
        date TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('spent', 'received')),
        envelope TEXT CHECK (envelope IN ('need', 'want', 'saving', 'surprise')),
        category_id INTEGER NOT NULL REFERENCES categories (id),
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        note TEXT NOT NULL DEFAULT '',
        wish_id INTEGER REFERENCES wishes (id) ON DELETE SET NULL,
        to_wish_fund_cents INTEGER NOT NULL DEFAULT 0,
        from_general_cents INTEGER NOT NULL DEFAULT 0,
        from_wish_fund_cents INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        CHECK (
            (kind = 'received' AND envelope IS NULL)
            OR (kind = 'spent' AND envelope IS NOT NULL)
        ),
        CHECK (length(note) <= 280)
    );
    CREATE INDEX entries_date ON entries (date);
    CREATE INDEX entries_category ON entries (category_id);

    CREATE TABLE transfers (
        id INTEGER PRIMARY KEY,
        date TEXT NOT NULL,
        to_wish_fund_cents INTEGER NOT NULL,
        created_at TEXT NOT NULL
    );

    CREATE TABLE wishes (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        price_cents INTEGER NOT NULL CHECK (price_cents > 0),
        url TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        position INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active', 'bought', 'given_away')),
        created_on TEXT NOT NULL,
        image TEXT,
        crop_x REAL,
        crop_y REAL,
        crop_size REAL,
        bought_entry_id INTEGER REFERENCES entries (id) ON DELETE SET NULL,
        CHECK (length(note) <= 280)
    );

    CREATE TABLE quiet_days (
        date TEXT PRIMARY KEY
    );

    CREATE TABLE reflections (
        month TEXT PRIMARY KEY,
        text TEXT NOT NULL
    );
",
    "
    INSERT INTO categories (name, kind, default_envelope, icon, position) VALUES
        ('Groceries', 'spending', 'need', 'shopping-cart', 1),
        ('Home', 'spending', 'need', 'house', 2),
        ('Utilities', 'spending', 'need', 'zap', 3),
        ('Transport', 'spending', 'need', 'fuel', 4),
        ('Health', 'spending', 'need', 'cross', 5),
        ('Snacks', 'spending', 'want', 'cookie', 6),
        ('Eating out', 'spending', 'want', 'utensils', 7),
        ('Coffee', 'spending', 'want', 'coffee', 8),
        ('Shopping', 'spending', 'want', 'shopping-bag', 9),
        ('Subscriptions', 'spending', 'want', 'repeat', 10),
        ('Entertainment', 'spending', 'want', 'clapperboard', 11),
        ('Gifts', 'spending', 'want', 'gift', 12),
        ('Repairs', 'spending', 'surprise', 'wrench', 13),
        ('Savings', 'spending', 'saving', 'piggy-bank', 14),
        ('Tithing', 'spending', 'need', 'hand-heart', 15);
    UPDATE categories SET is_tithing = 1 WHERE name = 'Tithing';
    INSERT INTO categories (name, kind, default_envelope, icon, position) VALUES
        ('Salary', 'income', NULL, 'banknote', 1),
        ('Side income', 'income', NULL, 'briefcase', 2),
        ('Gift received', 'income', NULL, 'gift', 3);
"
);

/// The migrations every module adds to, in order. `PRAGMA user_version` holds
/// how many have been applied.
pub const MIGRATIONS: &[&str] = &[MIGRATION_1];

/// The shared database, or the reason it could not be opened.
pub struct Database(Result<Mutex<Connection>, String>);

impl Database {
    /// Opens the database, applies the migrations and writes today's backup.
    /// The backup runs before the connection is shared with any command.
    pub fn open(path: &Path, backups: &Path, today: NaiveDate) -> Self {
        Self(open_with(path, MIGRATIONS).and_then(|mut connection| {
            backup_daily(&mut connection, backups, today)?;
            Ok(Mutex::new(connection))
        }))
    }

    /// Runs `f` with the connection, or returns the error from opening it.
    pub fn with<T, E: From<String>>(&self, f: impl FnOnce(&mut Connection) -> Result<T, E>) -> Result<T, E> {
        let connection = self.0.as_ref().map_err(|e| E::from(e.clone()))?;
        let mut connection = connection
            .lock()
            .map_err(|_| E::from("The database lock is poisoned".to_string()))?;
        f(&mut connection)
    }
}

/// An in-memory database with the real migrations, for tests.
pub fn open_memory() -> Connection {
    let mut connection = Connection::open_in_memory().unwrap();
    connection.pragma_update(None, "foreign_keys", true).unwrap();
    migrate(&mut connection, MIGRATIONS).unwrap();
    connection
}

/// Empties every table and reseeds the categories. Only a `wdio` build calls
/// this, before each end-to-end scenario.
pub fn reset(connection: &mut Connection) -> Result<(), String> {
    let transaction = connection.transaction().map_err(|e| e.to_string())?;
    transaction
        .execute_batch(
            "DELETE FROM entries;
             DELETE FROM wishes;
             DELETE FROM transfers;
             DELETE FROM quiet_days;
             DELETE FROM reflections;
             DELETE FROM categories;",
        )
        .map_err(|e| e.to_string())?;
    transaction.execute_batch(SEED).map_err(|e| e.to_string())?;
    transaction.commit().map_err(|e| e.to_string())
}

/// Opens or creates the database at `path` and applies `migrations`.
pub fn open_with(path: &Path, migrations: &[&str]) -> Result<Connection, String> {
    let existed = path.exists();
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder)
            .map_err(|e| format!("Could not create the data folder {}: {e}", folder.display()))?;
    }
    let mut connection =
        Connection::open(path).map_err(|e| format!("Could not open the database {}: {e}", path.display()))?;
    connection.pragma_update(None, "foreign_keys", true).map_err(|e| e.to_string())?;

    if existed && stored_version(&connection)? < migrations.len() {
        let backup = backup_path(path);
        std::fs::copy(path, &backup)
            .map_err(|e| format!("Could not back up the database to {}: {e}", backup.display()))?;
    }
    migrate(&mut connection, migrations)?;
    Ok(connection)
}

fn backup_path(path: &Path) -> PathBuf {
    let mut name = OsString::from(path.as_os_str());
    name.push(".bak");
    PathBuf::from(name)
}

fn stored_version(connection: &Connection) -> Result<usize, String> {
    let version: i64 =
        connection.pragma_query_value(None, "user_version", |row| row.get(0)).map_err(|e| e.to_string())?;
    usize::try_from(version).map_err(|_| format!("The database has an invalid version, {version}"))
}

/// Applies the migrations after the stored version, in one transaction.
pub fn migrate(connection: &mut Connection, migrations: &[&str]) -> Result<(), String> {
    let current = stored_version(connection)?;
    if current > migrations.len() {
        return Err(format!(
            "The database is from a newer version of Zaimu (version {current}, this app knows {})",
            migrations.len()
        ));
    }
    if current == migrations.len() {
        return Ok(());
    }

    let transaction = connection.transaction().map_err(|e| e.to_string())?;
    for (index, sql) in migrations.iter().enumerate().skip(current) {
        transaction
            .execute_batch(sql)
            .map_err(|e| format!("Database migration {} failed: {e}", index + 1))?;
    }
    transaction.pragma_update(None, "user_version", migrations.len() as i64).map_err(|e| e.to_string())?;
    transaction.commit().map_err(|e| e.to_string())
}

/// Writes `backups/zaimu-YYYY-MM-DD.db` once a day and keeps the 7 newest.
pub fn backup_daily(connection: &mut Connection, backups: &Path, today: NaiveDate) -> Result<(), String> {
    std::fs::create_dir_all(backups)
        .map_err(|e| format!("Could not create the backup folder {}: {e}", backups.display()))?;
    let path = backups.join(format!("zaimu-{}.db", today.format("%Y-%m-%d")));
    if !path.exists() {
        let escaped = path.to_string_lossy().replace('\'', "''");
        connection
            .execute_batch(&format!("VACUUM INTO '{escaped}'"))
            .map_err(|e| format!("Could not back up the database to {}: {e}", path.display()))?;
    }
    prune(backups, 7)
}

fn prune(backups: &Path, keep: usize) -> Result<(), String> {
    let mut files: Vec<PathBuf> = std::fs::read_dir(backups)
        .map_err(|e| format!("Could not read the backup folder {}: {e}", backups.display()))?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with("zaimu-") && name.ends_with(".db"))
        })
        .collect();
    files.sort();
    while files.len() > keep {
        let oldest = files.remove(0);
        std::fs::remove_file(&oldest)
            .map_err(|e| format!("Could not remove the old backup {}: {e}", oldest.display()))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    fn version(connection: &Connection) -> i64 {
        connection.pragma_query_value(None, "user_version", |row| row.get(0)).unwrap()
    }

    fn has_table(connection: &Connection, name: &str) -> bool {
        connection
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                [name],
                |row| row.get::<_, i64>(0),
            )
            .unwrap()
            == 1
    }

    fn count(connection: &Connection, table: &str) -> i64 {
        connection.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn migration_one_creates_every_table_in_the_design() {
        let connection = open_memory();
        for table in ["categories", "entries", "transfers", "wishes", "quiet_days", "reflections"] {
            assert!(has_table(&connection, table), "{table} is missing");
        }
        assert_eq!(version(&connection), 1);
    }

    #[test]
    fn the_seed_has_the_fifteen_spending_and_three_income_categories() {
        let connection = open_memory();
        assert_eq!(count(&connection, "categories"), 18);
        let spending: i64 = connection
            .query_row("SELECT count(*) FROM categories WHERE kind = 'spending'", [], |row| row.get(0))
            .unwrap();
        let income: i64 = connection
            .query_row("SELECT count(*) FROM categories WHERE kind = 'income'", [], |row| row.get(0))
            .unwrap();
        assert_eq!((spending, income), (15, 3));
        assert_eq!(count(&connection, "entries"), 0);
        assert_eq!(count(&connection, "wishes"), 0);

        let (name, envelope, icon, tithing): (String, String, String, i64) = connection
            .query_row(
                "SELECT name, default_envelope, icon, is_tithing FROM categories WHERE is_tithing = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .unwrap();
        assert_eq!((name.as_str(), envelope.as_str(), icon.as_str()), ("Tithing", "need", "hand-heart"));
        assert_eq!(tithing, 1);

        let salaries: i64 = connection
            .query_row(
                "SELECT count(*) FROM categories WHERE kind = 'income' AND default_envelope IS NULL",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(salaries, 3);
    }

    #[test]
    fn the_seed_is_applied_only_once() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("zaimu.db");
        drop(open_with(&path, MIGRATIONS).unwrap());
        let connection = open_with(&path, MIGRATIONS).unwrap();
        assert_eq!(count(&connection, "categories"), 18);
    }

    #[test]
    fn a_new_database_gets_no_backup_file() {
        let dir = tempdir().unwrap();
        open_with(&dir.path().join("zaimu.db"), MIGRATIONS).unwrap();
        assert!(!dir.path().join("zaimu.db.bak").exists());
    }

    #[test]
    fn an_old_file_gets_a_backup_and_upgrades() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("zaimu.db");
        drop(open_with(&path, &MIGRATIONS[..0]).unwrap());
        let connection = open_with(&path, MIGRATIONS).unwrap();
        assert_eq!(version(&connection), 1);
        let backup = Connection::open(dir.path().join("zaimu.db.bak")).unwrap();
        assert_eq!(version(&backup), 0);
    }

    #[test]
    fn refuses_a_database_from_a_newer_app() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("zaimu.db");
        drop(open_with(&path, MIGRATIONS).unwrap());
        let error = open_with(&path, &[]).unwrap_err();
        assert!(error.contains("newer"), "{error}");
    }

    #[test]
    fn a_failed_migration_leaves_the_database_as_it_was() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("zaimu.db");
        drop(open_with(&path, &MIGRATIONS[..0]).unwrap());
        let error = open_with(&path, &[MIGRATION_1, "THIS IS NOT SQL;"]).unwrap_err();
        assert!(error.contains("migration 2"), "{error}");
        let connection = Connection::open(&path).unwrap();
        assert_eq!(version(&connection), 0);
        assert!(!has_table(&connection, "categories"));
    }

    #[test]
    fn the_backup_writes_one_file_per_day_and_skips_a_second_start() {
        let dir = tempdir().unwrap();
        let mut connection = open_memory();
        let backups = dir.path().join("backups");

        backup_daily(&mut connection, &backups, day("2026-10-19")).unwrap();
        assert!(backups.join("zaimu-2026-10-19.db").exists());
        std::fs::write(backups.join("zaimu-2026-10-19.db"), b"not a database").unwrap();

        // A second start on the same day writes nothing, or the marker is gone.
        backup_daily(&mut connection, &backups, day("2026-10-19")).unwrap();
        assert_eq!(std::fs::read(backups.join("zaimu-2026-10-19.db")).unwrap(), b"not a database");
    }

    #[test]
    fn the_backup_keeps_the_seven_newest_copies() {
        let dir = tempdir().unwrap();
        let mut connection = open_memory();
        let backups = dir.path().join("backups");

        for date in 1..=9 {
            backup_daily(&mut connection, &backups, day(&format!("2026-10-{date:02}"))).unwrap();
        }

        let mut names: Vec<String> = std::fs::read_dir(&backups)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        assert_eq!(names.len(), 7);
        assert_eq!(names.first().unwrap(), "zaimu-2026-10-03.db");
        assert_eq!(names.last().unwrap(), "zaimu-2026-10-09.db");
    }

    #[test]
    fn the_backup_is_a_usable_copy_of_the_database() {
        let dir = tempdir().unwrap();
        let mut connection = open_memory();
        let backups = dir.path().join("backups");
        backup_daily(&mut connection, &backups, day("2026-10-19")).unwrap();

        let copy = Connection::open(backups.join("zaimu-2026-10-19.db")).unwrap();
        assert_eq!(count(&copy, "categories"), 18);
    }

    #[test]
    fn every_connection_has_foreign_keys_on() {
        let connection = open_memory();
        let on: i64 = connection.pragma_query_value(None, "foreign_keys", |row| row.get(0)).unwrap();
        assert_eq!(on, 1);
    }

    #[test]
    fn reset_empties_the_tables_and_reseeds_the_categories() {
        let mut connection = open_memory();
        connection
            .execute(
                "INSERT INTO entries (date, kind, envelope, category_id, amount_cents, created_at)
                 VALUES ('2026-10-19', 'spent', 'need', 1, 100, '2026-10-19T09:00:00')",
                [],
            )
            .unwrap();
        connection.execute("INSERT INTO quiet_days (date) VALUES ('2026-10-19')", []).unwrap();

        reset(&mut connection).unwrap();

        assert_eq!(count(&connection, "categories"), 18);
        assert_eq!(count(&connection, "entries"), 0);
        assert_eq!(count(&connection, "quiet_days"), 0);
    }

    /// FNV-1a over 64 bits, so the guard needs no new dependency. A hash only
    /// has to notice a change, not resist one.
    fn fnv1a64(text: &str) -> u64 {
        let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
        for byte in text.as_bytes() {
            hash ^= u64::from(*byte);
            hash = hash.wrapping_mul(0x100_0000_01b3);
        }
        hash
    }

    /// The hash of each migration as it is today. An app that runs against a
    /// live database may not remove, reorder or edit one, so a change to any of
    /// these fails the test and asks for a new migration instead.
    const MIGRATION_HASHES: [u64; 1] = [0x0eada_579a_9c84_7b8];

    fn check_pinned_migrations(migrations: &[&str]) -> Result<(), String> {
        if migrations.len() < MIGRATION_HASHES.len() {
            return Err(format!(
                "only {} migrations, and the first {} are pinned; add a new one instead of removing one",
                migrations.len(),
                MIGRATION_HASHES.len()
            ));
        }
        for (index, (sql, expected)) in migrations.iter().zip(MIGRATION_HASHES).enumerate() {
            if fnv1a64(sql) != expected {
                return Err(format!(
                    "migration {} changed (hash {:#x}); add a new one instead",
                    index + 1,
                    fnv1a64(sql)
                ));
            }
        }
        Ok(())
    }

    #[test]
    fn existing_migrations_are_unchanged() {
        check_pinned_migrations(MIGRATIONS).unwrap();
    }

    #[test]
    fn the_guard_fails_when_a_pinned_migration_is_edited() {
        let changed = format!("{} ", MIGRATION_1);
        assert!(check_pinned_migrations(&[&changed]).is_err());
    }
}
