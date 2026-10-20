use std::path::{Path, PathBuf};

/// Where the app keeps its files.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Paths {
    /// Holds `zaimu.db`, `images/` and `backups/`.
    pub data_dir: PathBuf,
    /// True when an e2e override moved the folder.
    pub e2e: bool,
}

impl Paths {
    /// The wish images and profile photo.
    pub fn images_dir(&self) -> PathBuf {
        self.data_dir.join("images")
    }
}

/// Works out the paths from the app data folder. A usable `e2e_dir` replaces
/// it, so a test run never touches real data.
pub fn resolve_paths(data_dir: &Path, e2e_dir: Option<&Path>) -> Paths {
    match e2e_dir.filter(|dir| !dir.as_os_str().is_empty()) {
        Some(dir) => Paths { data_dir: dir.to_path_buf(), e2e: true },
        None => Paths { data_dir: data_dir.to_path_buf(), e2e: false },
    }
}

/// The e2e folder comes from `ZAIMU_E2E_DIR`, which only a `wdio` build reads.
#[cfg(feature = "wdio")]
fn e2e_dir() -> Option<PathBuf> {
    std::env::var_os("ZAIMU_E2E_DIR").map(PathBuf::from)
}

#[cfg(not(feature = "wdio"))]
fn e2e_dir() -> Option<PathBuf> {
    None
}

/// The paths for this build: the real one, or the e2e one in a `wdio` build.
pub fn resolve(data_dir: &Path) -> Paths {
    resolve_paths(data_dir, e2e_dir().as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uses_the_app_data_folder_without_an_override() {
        let paths = resolve_paths(Path::new("/home/u/.local/share/com.petrusjohannesmaas.zaimu"), None);
        assert_eq!(paths.data_dir, Path::new("/home/u/.local/share/com.petrusjohannesmaas.zaimu"));
        assert!(!paths.e2e);
    }

    #[test]
    fn the_override_replaces_the_data_folder() {
        let paths = resolve_paths(
            Path::new("/home/u/.local/share/com.petrusjohannesmaas.zaimu"),
            Some(Path::new("/tmp/e2e")),
        );
        assert_eq!(paths.data_dir, Path::new("/tmp/e2e"));
        assert!(paths.e2e);
    }

    #[test]
    fn ignores_an_empty_override() {
        let paths = resolve_paths(Path::new("/home/u/.local/share/app"), Some(Path::new("")));
        assert_eq!(paths.data_dir, Path::new("/home/u/.local/share/app"));
        assert!(!paths.e2e);
    }

    #[test]
    fn a_normal_build_never_reads_the_e2e_variable() {
        // Without the `wdio` feature `e2e_dir` is always None, whatever the
        // environment holds.
        if !cfg!(feature = "wdio") {
            assert!(e2e_dir().is_none());
        }
    }
}
