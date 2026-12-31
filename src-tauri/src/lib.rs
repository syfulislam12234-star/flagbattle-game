#[cfg(desktop)]
fn append_startup_log(line: &str) {
    use std::fs::OpenOptions;
    use std::io::Write;

    let log_path = std::env::temp_dir().join("wfbr-tauri-startup.log");
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&log_path) {
        let _ = writeln!(file, "{line}");
        let _ = file.flush();
        let _ = file.sync_all();
    }
}

#[cfg(desktop)]
fn reset_startup_log() {
    use std::fs::File;
    use std::io::Write;

    let log_path = std::env::temp_dir().join("wfbr-tauri-startup.log");
    if let Ok(mut file) = File::create(&log_path) {
        let _ = writeln!(file, "=== World Flag Battle Royale Tauri Startup ===");
        let _ = file.flush();
        let _ = file.sync_all();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(desktop)]
    {
        reset_startup_log();
        append_startup_log(&format!(
            "run_enter cfg_dev={} custom_protocol_feature={}",
            cfg!(dev),
            cfg!(feature = "custom-protocol")
        ));

        let prev_hook = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            append_startup_log(&format!("PANIC: {info}"));
            prev_hook(info);
        }));
    }

    tauri::Builder::default()
        .setup(|app| {
            #[cfg(desktop)]
            {
                use tauri::{Manager, Url};

                let index_bytes = app
                    .asset_resolver()
                    .get("index.html".to_string())
                    .map(|asset| asset.bytes.len());
                let is_dev = cfg!(dev);
                let has_custom_protocol = cfg!(feature = "custom-protocol");
                let frontend_dist = app
                    .config()
                    .build
                    .frontend_dist
                    .as_ref()
                    .map(|d| format!("{d:?}"))
                    .unwrap_or_else(|| "None".to_string());

                append_startup_log(&format!(
                    "setup embedded_index_bytes={index_bytes:?} cfg_dev={is_dev} custom_protocol_feature={has_custom_protocol} frontend_dist={frontend_dist}"
                ));

                if let Some(window) = app.get_webview_window("main") {
                    let initial_url = window
                        .url()
                        .map(|u| u.to_string())
                        .unwrap_or_else(|e| format!("ERR: {e}"));
                    append_startup_log(&format!("initial_window_url={initial_url}"));

                    let diag_base = format!(
                        "initial_url={initial_url}\nembedded_index_bytes={index_bytes:?}\ncfg_dev={is_dev}\ncustom_protocol_feature={has_custom_protocol}\nfrontend_dist={frontend_dist}"
                    );
                    let missing_index = index_bytes.is_none();
                    let win_clone = window.clone();

                    std::thread::spawn(move || {
                        let check_blank = |w: &tauri::WebviewWindow| -> (bool, String) {
                            let cur = w.url().map(|u| u.to_string()).unwrap_or_default();
                            let blank = cur.is_empty() || cur.starts_with("about:blank");
                            (blank, cur)
                        };

                        std::thread::sleep(std::time::Duration::from_millis(1500));
                        let (blank1, url1) = check_blank(&win_clone);
                        append_startup_log(&format!("watchdog_1500ms url={url1} blank={blank1}"));

                        // Active fallback navigation if WebView2 booted on about:blank
                        if blank1 && !missing_index {
                            for candidate in [
                                "http://tauri.localhost/index.html",
                                "https://tauri.localhost/index.html",
                            ] {
                                if let Ok(target) = Url::parse(candidate) {
                                    let res = win_clone.navigate(target);
                                    append_startup_log(&format!("navigate_fallback {candidate} => {res:?}"));
                                    std::thread::sleep(std::time::Duration::from_millis(2000));
                                    let (still_blank, after_url) = check_blank(&win_clone);
                                    append_startup_log(&format!("post_navigate url={after_url} blank={still_blank}"));
                                    if !still_blank {
                                        return;
                                    }
                                }
                            }
                        }

                        // Final check: inject dark diagnostic HTML if still blank or missing embedded index.html
                        let (final_blank, final_url) = check_blank(&win_clone);
                        if missing_index || final_blank {
                            let full_diag = format!("{diag_base}\nfinal_url={final_url}")
                                .replace('\\', "\\\\")
                                .replace('\'', "\\'")
                                .replace('\r', "")
                                .replace('\n', "\\n");

                            let script = format!(
                                r#"(function(){{
                                    var cur = String(window.location.href || '');
                                    var root = document.getElementById('root');
                                    if (!{missing} && root && root.childElementCount > 0) return;
                                    document.documentElement.style.background = '#060913';
                                    document.body.style.cssText = 'margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#060913;color:#f1f5f9;font-family:system-ui,sans-serif;padding:24px;box-sizing:border-box;';
                                    document.body.innerHTML =
                                      '<div style="max-width:680px;width:100%;background:#0b1120;border:1px solid rgba(244,63,94,.45);border-radius:16px;padding:24px;box-sizing:border-box;">' +
                                      '<h1 style="margin:0 0 8px;font-size:20px;color:#fb7185;">Tauri WebView Startup Diagnostic</h1>' +
                                      '<p style="margin:0 0 12px;font-size:13px;color:#94a3b8;">The webview stayed on <code>' + cur.replace(/</g,'&lt;') + '</code> or failed to mount React.</p>' +
                                      '<pre style="margin:0 0 16px;padding:12px;background:#020617;border-radius:8px;color:#cbd5e1;font-size:12px;white-space:pre-wrap;word-break:break-word;">{summary}</pre>' +
                                      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                                      '<button onclick="location.href=\'http://tauri.localhost/index.html\'" style="padding:8px 14px;border:0;border-radius:8px;background:#38bdf8;color:#020617;font-weight:600;cursor:pointer;">Try http://tauri.localhost</button>' +
                                      '<button onclick="location.href=\'https://tauri.localhost/index.html\'" style="padding:8px 14px;border:0;border-radius:8px;background:#334155;color:#f8fafc;font-weight:600;cursor:pointer;">Try https://tauri.localhost</button>' +
                                      '</div></div>';
                                }})();"#,
                                missing = if missing_index { "true" } else { "false" },
                                summary = full_diag
                            );
                            let eval_res = win_clone.eval(script);
                            append_startup_log(&format!("fallback_eval => {eval_res:?}"));
                        } else {
                            append_startup_log("startup_ok");
                        }
                    });
                } else {
                    append_startup_log("ERR: main webview window not found");
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
