mod firewall;
mod uac_shortcut;

use firewall::{AddPortRuleRequest, AddProgramRuleRequest, FirewallRuleDto, RuleSelector};
use uac_shortcut::SkipUacStatus;

#[tauri::command]
fn check_is_admin() -> bool {
    firewall::is_admin()
}

#[tauri::command]
async fn list_firewall_rules() -> Result<Vec<FirewallRuleDto>, String> {
    tauri::async_runtime::spawn_blocking(firewall::list_rules)
        .await
        .map_err(|e| format!("后台任务执行失败: {}", e))?
}

#[tauri::command]
async fn set_firewall_rule_enabled(selector: RuleSelector, enabled: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || firewall::set_rule_enabled(selector, enabled))
        .await
        .map_err(|e| format!("后台任务执行失败: {}", e))?
}

#[tauri::command]
async fn delete_firewall_rule(selector: RuleSelector) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || firewall::delete_rule(selector))
        .await
        .map_err(|e| format!("后台任务执行失败: {}", e))?
}

#[tauri::command]
async fn add_port_firewall_rule(req: AddPortRuleRequest) -> Result<Vec<FirewallRuleDto>, String> {
    tauri::async_runtime::spawn_blocking(move || firewall::add_port_rule(req))
        .await
        .map_err(|e| format!("后台任务执行失败: {}", e))?
}

#[tauri::command]
async fn add_program_firewall_rule(
    req: AddProgramRuleRequest,
) -> Result<Vec<FirewallRuleDto>, String> {
    tauri::async_runtime::spawn_blocking(move || firewall::add_program_rule(req))
        .await
        .map_err(|e| format!("后台任务执行失败: {}", e))?
}

#[tauri::command]
async fn get_skip_uac_status() -> Result<SkipUacStatus, String> {
    tauri::async_runtime::spawn_blocking(uac_shortcut::get_status)
        .await
        .map_err(|e| format!("后台任务执行失败: {}", e))?
}

#[tauri::command]
async fn install_skip_uac_shortcut() -> Result<SkipUacStatus, String> {
    tauri::async_runtime::spawn_blocking(uac_shortcut::install_shortcut)
        .await
        .map_err(|e| format!("后台任务执行失败: {}", e))?
}

#[tauri::command]
async fn remove_skip_uac_shortcut() -> Result<SkipUacStatus, String> {
    tauri::async_runtime::spawn_blocking(uac_shortcut::remove_shortcut)
        .await
        .map_err(|e| format!("后台任务执行失败: {}", e))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            check_is_admin,
            list_firewall_rules,
            set_firewall_rule_enabled,
            delete_firewall_rule,
            add_port_firewall_rule,
            add_program_firewall_rule,
            get_skip_uac_status,
            install_skip_uac_shortcut,
            remove_skip_uac_shortcut,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
