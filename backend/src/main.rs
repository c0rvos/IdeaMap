use std::env;
use std::fs::{self, File};
use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};

fn valid_key(key: &str) -> bool {
    (6..=64).contains(&key.len())
        && key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn target(dir: &Path, name: &str) -> io::Result<PathBuf> {
    match name {
        "workspace.json" | "backups.json" => Ok(dir.join(name)),
        key if valid_key(key) => Ok(dir.join("media").join(format!("{key}.media"))),
        _ => Err(io::Error::new(
            ErrorKind::InvalidInput,
            "Invalid storage key",
        )),
    }
}

fn store(path: &Path, size: u64) -> io::Result<()> {
    fs::create_dir_all(path.parent().unwrap())?;
    let temp = path.with_extension(format!("{}.tmp", std::process::id()));
    let mut file = File::create_new(&temp)?;
    let result = (|| {
        if io::copy(&mut io::stdin().lock(), &mut file)? != size {
            return Err(io::Error::new(ErrorKind::UnexpectedEof, "Incomplete write"));
        }
        file.sync_all()?;
        drop(file);
        fs::rename(&temp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result
}

fn run() -> io::Result<()> {
    let mut args = env::args_os().skip(1);
    let dir = PathBuf::from(args.next().unwrap_or_default());
    let action = args.next().unwrap_or_default();
    let name = args.next().unwrap_or_default();
    let key = name.to_str().unwrap_or_default();
    if !dir.is_absolute() {
        return Err(io::Error::new(
            ErrorKind::InvalidInput,
            "Missing storage folder",
        ));
    }
    match action.to_str() {
        Some("list") => {
            let mut out = io::stdout().lock();
            for entry in fs::read_dir(dir.join("media"))? {
                let name = entry?.file_name();
                if let Some(id) = name
                    .to_string_lossy()
                    .strip_suffix(".media")
                    .filter(|k| valid_key(k))
                {
                    writeln!(out, "{id}")?;
                }
            }
            Ok(())
        }
        Some("read") => {
            let mut file = File::open(target(&dir, key)?)?;
            io::copy(&mut file, &mut io::stdout().lock())?;
            Ok(())
        }
        Some("write") => {
            let size = args
                .next()
                .and_then(|s| s.to_str()?.parse().ok())
                .ok_or_else(|| io::Error::new(ErrorKind::InvalidInput, "Missing size"))?;
            store(&target(&dir, key)?, size)
        }
        Some("delete") if valid_key(key) => fs::remove_file(target(&dir, key)?),
        _ => Err(io::Error::new(
            ErrorKind::InvalidInput,
            "Unknown storage operation",
        )),
    }
}

fn main() {
    if let Err(err) = run() {
        if err.kind() == ErrorKind::NotFound {
            std::process::exit(2);
        }
        eprintln!("{err}");
        std::process::exit(1);
    }
}
