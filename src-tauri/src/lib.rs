#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(desktop)]
            {
                use tauri::Manager;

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

                if let Some(window) = app.get_webview_window("main") {
                    let initial_url = window
                        .url()
                        .map(|u| u.to_string())
                        .unwrap_or_else(|e| format!("ERR: {e}"));

                    let diag_summary = format!(
                        "url={initial_url}\nembedded_index_bytes={index_bytes:?}\ncfg_dev={is_dev}\ncustom_protocol_feature={has_custom_protocol}\nfrontend_dist={frontend_dist}"
                    );

                    // Write startup diagnostic log to %TEMP% on Windows for easy inspection
                    #[cfg(target_os = "windows")]
                    {
                        let log_path = std::env::temp_dir().join("wfbr-tauri-startup.log");
                        let _ = std::fs::write(&log_path, &diag_summary);
                    }

                    // If window stays on about:blank or #root is still empty after 3s,
                    // render an explicit dark diagnostic panel instead of a blank white screen.
                    let win_clone = window.clone();
                    let summary_for_js = diag_summary
                        .replace('\\', "\\\\")
                        .replace('\'', "\\'")
                        .replace('\r', "")
                        .replace('\n', "\\n");
                    let missing_index = index_bytes.is_none();

                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_millis(3000));
                        let current_url = win_clone
                            .url()
                            .map(|u| u.to_string())
                            .unwrap_or_default();
                        let on_blank = current_url.is_empty() || current_url.starts_with("about:blank");

                        if missing_index || on_blank {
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
                                      '<pre style="margin:0 0 16px;padding:12px;background:#020617;border-radius:8px;color:#cbd5e1;font-size:12px;white-space:pre-wrap;word-break:break-word;">{summary}\nlive_href=' + cur + '</pre>' +
                                      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                                      '<button onclick="location.href=\'http://tauri.localhost/index.html\'" style="padding:8px 14px;border:0;border-radius:8px;background:#38bdf8;color:#020617;font-weight:600;cursor:pointer;">Try http://tauri.localhost</button>' +
                                      '<button onclick="location.href=\'https://tauri.localhost/index.html\'" style="padding:8px 14px;border:0;border-radius:8px;background:#334155;color:#f8fafc;font-weight:600;cursor:pointer;">Try https://tauri.localhost</button>' +
                                      '</div></div>';
                                }})();"#,
                                missing = if missing_index { "true" } else { "false" },
                                summary = summary_for_js
                            );
                            let _ = win_clone.eval(script);
                        }
                    });
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
