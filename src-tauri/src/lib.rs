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
            "run_enter tauri_is_dev={} cfg_dev={} cfg_debug_assertions={} custom_protocol_feature={}",
            tauri::is_dev(),
            cfg!(dev),
            cfg!(debug_assertions),
            cfg!(feature = "custom-protocol")
        ));

        let prev_hook = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            append_startup_log(&format!("PANIC: {info}"));
            prev_hook(info);
        }));
    }

    tauri::Builder::default()
        .on_page_load(|webview, payload| {
            #[cfg(desktop)]
            {
                append_startup_log(&format!(
                    "on_page_load label={} event={:?} url={}",
                    webview.label(),
                    payload.event(),
                    payload.url()
                ));
            }
            let _ = (webview, payload);
        })
        .on_webview_event(|webview, event| {
            #[cfg(desktop)]
            {
                append_startup_log(&format!(
                    "on_webview_event label={} event={event:?}",
                    webview.label()
                ));
            }
            let _ = (webview, event);
        })
        .setup(|app| {
            #[cfg(desktop)]
            {
                use tauri::Manager;

                let resolver = app.asset_resolver();
                let index_no_slash = resolver.get("index.html".to_string());
                let index_with_slash = resolver.get("/index.html".to_string());

                let index_no_slash_desc = match &index_no_slash {
                    Some(asset) => format!(
                        "Some(bytes={}, mime={}, csp={:?})",
                        asset.bytes.len(),
                        asset.mime_type,
                        asset.csp_header
                    ),
                    None => "None".to_string(),
                };
                let index_with_slash_desc = match &index_with_slash {
                    Some(asset) => format!(
                        "Some(bytes={}, mime={}, csp={:?})",
                        asset.bytes.len(),
                        asset.mime_type,
                        asset.csp_header
                    ),
                    None => "None".to_string(),
                };

                let mut asset_count: usize = 0;
                let mut sample_keys: Vec<String> = Vec::new();
                for (key, _bytes) in resolver.iter() {
                    if sample_keys.len() < 20 {
                        sample_keys.push(key.to_string());
                    }
                    asset_count += 1;
                }
                let missing_index = index_no_slash.is_none() && index_with_slash.is_none();

                let is_dev = tauri::is_dev();
                let cfg_dev = cfg!(dev);
                let has_custom_protocol = cfg!(feature = "custom-protocol");
                let frontend_dist = app
                    .config()
                    .build
                    .frontend_dist
                    .as_ref()
                    .map(|d| format!("{d:?}"))
                    .unwrap_or_else(|| "None".to_string());
                let dev_url = app
                    .config()
                    .build
                    .dev_url
                    .as_ref()
                    .map(|u| u.to_string())
                    .unwrap_or_else(|| "None".to_string());
                let main_use_https = app
                    .config()
                    .app
                    .windows
                    .iter()
                    .find(|w| w.label == "main")
                    .map(|w| w.use_https_scheme);
                let main_cfg_url = app
                    .config()
                    .app
                    .windows
                    .iter()
                    .find(|w| w.label == "main")
                    .map(|w| format!("{:?}", w.url))
                    .unwrap_or_else(|| "None".to_string());

                append_startup_log(&format!(
                    "setup tauri_is_dev={is_dev} cfg_dev={cfg_dev} custom_protocol_feature={has_custom_protocol} frontend_dist={frontend_dist} dev_url={dev_url} main_cfg_url={main_cfg_url} main_use_https={main_use_https:?}"
                ));
                append_startup_log(&format!(
                    "asset_resolver index.html={index_no_slash_desc} /index.html={index_with_slash_desc}"
                ));
                append_startup_log(&format!(
                    "asset_resolver_iter total={asset_count} sample={sample_keys:?}"
                ));

                if let Some(window) = app.get_webview_window("main") {
                    let initial_url = window
                        .url()
                        .map(|u| u.to_string())
                        .unwrap_or_else(|e| format!("ERR: {e}"));
                    append_startup_log(&format!("initial_window_url={initial_url}"));

                    let diag_base = format!(
                        "initial_url={initial_url}\ntauri_is_dev={is_dev}\ncfg_dev={cfg_dev}\ncustom_protocol_feature={has_custom_protocol}\nfrontend_dist={frontend_dist}\ndev_url={dev_url}\nmain_cfg_url={main_cfg_url}\nmain_use_https={main_use_https:?}\nasset_index={index_no_slash_desc}\nasset_slash_index={index_with_slash_desc}\nasset_total={asset_count}"
                    );
                    let win_clone = window.clone();

                    // Read-only watchdog: never override Tauri's built-in protocol navigation.
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_millis(3000));
                        let final_url = win_clone
                            .url()
                            .map(|u| u.to_string())
                            .unwrap_or_else(|e| format!("ERR: {e}"));
                        let is_blank = final_url.is_empty()
                            || final_url.starts_with("about:blank")
                            || final_url.starts_with("ERR:");
                        append_startup_log(&format!(
                            "watchdog_3000ms url={final_url} blank={is_blank} missing_index={missing_index}"
                        ));

                        if missing_index || is_blank {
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
                                      '<div style="max-width:720px;width:100%;background:#0b1120;border:1px solid rgba(244,63,94,.45);border-radius:16px;padding:24px;box-sizing:border-box;">' +
                                      '<h1 style="margin:0 0 8px;font-size:20px;color:#fb7185;">Tauri WebView Startup Diagnostic</h1>' +
                                      '<p style="margin:0 0 12px;font-size:13px;color:#94a3b8;">Current URL: <code>' + cur.replace(/</g,'&lt;') + '</code>. Check <code>%TEMP%\\wfbr-tauri-startup.log</code> for full asset and page load events.</p>' +
                                      '<pre style="margin:0;padding:12px;background:#020617;border-radius:8px;color:#cbd5e1;font-size:12px;white-space:pre-wrap;word-break:break-word;">{summary}</pre>' +
                                      '</div>';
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
