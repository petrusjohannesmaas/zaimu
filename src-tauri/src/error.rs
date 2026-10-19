use serde::Serialize;
use std::fmt;

/// What went wrong, so a screen can react to the kind and not parse the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorKind {
    /// The request itself is wrong, such as an empty name.
    Invalid,
    /// The row the command names does not exist.
    NotFound,
    /// The database or the disk failed.
    Storage,
}

/// The error every command returns. `message` is ready to show as it is.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AppError {
    pub kind: ErrorKind,
    pub message: String,
}

impl AppError {
    pub fn new(kind: ErrorKind, message: impl Into<String>) -> Self {
        Self { kind, message: message.into() }
    }

    pub fn invalid(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Invalid, message)
    }

    pub fn not_found(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::NotFound, message)
    }

    pub fn storage(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Storage, message)
    }
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

impl From<String> for AppError {
    fn from(message: String) -> Self {
        Self::storage(message)
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(error: rusqlite::Error) -> Self {
        Self::storage(error.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serialises_the_kind_in_snake_case_next_to_the_message() {
        let json = serde_json::to_value(AppError::new(ErrorKind::NotFound, "No.")).unwrap();
        assert_eq!(json, serde_json::json!({ "kind": "not_found", "message": "No." }));
    }

    #[test]
    fn names_every_kind_the_screens_react_to() {
        let kinds = [ErrorKind::Invalid, ErrorKind::NotFound, ErrorKind::Storage];
        let names: Vec<_> = kinds.iter().map(|k| serde_json::to_value(k).unwrap()).collect();
        assert_eq!(names, ["invalid", "not_found", "storage"]);
    }

    #[test]
    fn plain_text_errors_become_storage_errors() {
        let error: AppError = String::from("disk full").into();
        assert_eq!(error, AppError::storage("disk full"));
    }
}
