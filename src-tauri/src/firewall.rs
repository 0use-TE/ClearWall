use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FirewallRuleDto {
    pub id: String,
    pub raw_name: String,
    pub name: String,
    pub description: String,
    pub grouping: String,
    pub application_name: String,
    pub direction: String, // "in" | "out"
    pub action: String,    // "allow" | "block"
    pub enabled: bool,
    pub protocol: i32,
    pub protocol_label: String,
    pub local_ports: String,
    pub remote_ports: String,
    pub profiles: i32,
    pub profile_labels: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleSelector {
    pub raw_name: String,
    pub direction: String,
    pub action: String,
    pub protocol: i32,
    pub local_ports: String,
    pub application_name: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddPortRuleRequest {
    pub port: String,
    pub protocol: String,          // "tcp" | "udp" | "both"
    pub name: Option<String>,
    pub action: Option<String>,    // "allow" | "block", default "allow"
    pub direction: Option<String>, // "in" | "out", default "in"
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddProgramRuleRequest {
    pub program_path: String,
    pub action: String,            // "allow" | "block"
    pub direction: Option<String>, // "in" | "out" | "both"
    pub name: Option<String>,
}

fn protocol_to_label(protocol: i32) -> String {
    match protocol {
        6 => "TCP".to_string(),
        17 => "UDP".to_string(),
        256 => "任意".to_string(),
        1 => "ICMPv4".to_string(),
        58 => "ICMPv6".to_string(),
        2 => "IGMP".to_string(),
        47 => "GRE".to_string(),
        other => format!("协议 {}", other),
    }
}

fn profiles_to_labels(profiles: i32) -> Vec<String> {
    if profiles == 0x7FFF_FFFF || (profiles & 7) == 7 {
        return vec!["全部".to_string()];
    }
    let mut labels = Vec::new();
    if (profiles & 1) != 0 {
        labels.push("域".to_string());
    }
    if (profiles & 2) != 0 {
        labels.push("专用".to_string());
    }
    if (profiles & 4) != 0 {
        labels.push("公用".to_string());
    }
    if labels.is_empty() {
        labels.push("未知".to_string());
    }
    labels
}

fn validate_ports(port_str: &str) -> Result<String, String> {
    let cleaned: String = port_str
        .split(',')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(",");

    if cleaned.is_empty() {
        return Err("请输入端口号（如 8080 或 8000-8010）".to_string());
    }

    for part in cleaned.split(',') {
        if let Some((start_s, end_s)) = part.split_once('-') {
            let start: u16 = start_s
                .trim()
                .parse()
                .map_err(|_| format!("无效端口范围: {}", part))?;
            let end: u16 = end_s
                .trim()
                .parse()
                .map_err(|_| format!("无效端口范围: {}", part))?;
            if start == 0 || end == 0 || start > end {
                return Err(format!("端口范围无效（需在 1-65535 且起始 <= 结束）: {}", part));
            }
        } else {
            let p: u16 = part
                .parse()
                .map_err(|_| format!("无效端口号: {}", part))?;
            if p == 0 {
                return Err("端口号必须在 1-65535 之间".to_string());
            }
        }
    }

    Ok(cleaned)
}

#[cfg(windows)]
mod win_impl {
    use super::*;
    use windows::core::{BSTR, Interface, PCWSTR, VARIANT};
    use windows::Win32::Foundation::{RPC_E_CHANGED_MODE, VARIANT_FALSE, VARIANT_TRUE};
    use windows::Win32::NetworkManagement::WindowsFirewall::{
        INetFwPolicy2, INetFwRule, INetFwRules, NetFwPolicy2, NetFwRule, NET_FW_ACTION_ALLOW,
        NET_FW_ACTION_BLOCK, NET_FW_IP_PROTOCOL_ANY, NET_FW_IP_PROTOCOL_TCP,
        NET_FW_IP_PROTOCOL_UDP, NET_FW_PROFILE2_ALL, NET_FW_RULE_DIR_IN, NET_FW_RULE_DIR_OUT,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::System::Ole::IEnumVARIANT;
    use windows::Win32::UI::Shell::{IsUserAnAdmin, SHLoadIndirectString};

    struct ComGuard {
        should_uninit: bool,
    }

    impl ComGuard {
        fn new() -> Result<Self, String> {
            let hr = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
            if hr.is_ok() {
                Ok(Self {
                    should_uninit: true,
                })
            } else if hr == RPC_E_CHANGED_MODE {
                Ok(Self {
                    should_uninit: false,
                })
            } else {
                Err(format!("COM 初始化失败: {:?}", hr))
            }
        }
    }

    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.should_uninit {
                unsafe {
                    CoUninitialize();
                }
            }
        }
    }

    fn resolve_indirect_string(input: &str) -> String {
        if !input.starts_with('@') {
            return input.to_string();
        }
        let wide_src: Vec<u16> = input.encode_utf16().chain(std::iter::once(0)).collect();
        let mut buf = vec![0u16; 512];
        let hr = unsafe { SHLoadIndirectString(PCWSTR(wide_src.as_ptr()), &mut buf, None) };
        if hr.is_ok() {
            let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            let resolved = String::from_utf16_lossy(&buf[..end]);
            if !resolved.is_empty() {
                return resolved;
            }
        }
        input.to_string()
    }

    fn bstr_to_string(res: windows::core::Result<BSTR>) -> String {
        res.map(|b| b.to_string()).unwrap_or_default()
    }

    fn get_policy_rules() -> Result<INetFwRules, String> {
        let policy: INetFwPolicy2 = unsafe { CoCreateInstance(&NetFwPolicy2, None, CLSCTX_ALL) }
            .map_err(|e| format!("无法连接 Windows 防火墙服务 (INetFwPolicy2): {}", e))?;
        unsafe { policy.Rules() }.map_err(|e| format!("无法获取防火墙规则列表: {}", e))
    }

    fn rule_to_dto(rule: &INetFwRule, index: usize) -> FirewallRuleDto {
        let raw_name = bstr_to_string(unsafe { rule.Name() });
        let name = resolve_indirect_string(&raw_name);
        let raw_desc = bstr_to_string(unsafe { rule.Description() });
        let description = resolve_indirect_string(&raw_desc);
        let raw_group = bstr_to_string(unsafe { rule.Grouping() });
        let grouping = resolve_indirect_string(&raw_group);
        let application_name = bstr_to_string(unsafe { rule.ApplicationName() });
        let local_ports = bstr_to_string(unsafe { rule.LocalPorts() });
        let remote_ports = bstr_to_string(unsafe { rule.RemotePorts() });

        let dir_val = unsafe { rule.Direction() }.unwrap_or(NET_FW_RULE_DIR_IN);
        let direction = if dir_val == NET_FW_RULE_DIR_OUT {
            "out".to_string()
        } else {
            "in".to_string()
        };

        let act_val = unsafe { rule.Action() }.unwrap_or(NET_FW_ACTION_ALLOW);
        let action = if act_val == NET_FW_ACTION_BLOCK {
            "block".to_string()
        } else {
            "allow".to_string()
        };

        let enabled = unsafe { rule.Enabled() }
            .map(|v| v == VARIANT_TRUE)
            .unwrap_or(false);

        let protocol = unsafe { rule.Protocol() }.unwrap_or(256);
        let protocol_label = protocol_to_label(protocol);

        let profiles = unsafe { rule.Profiles() }.unwrap_or(NET_FW_PROFILE2_ALL.0);
        let profile_labels = profiles_to_labels(profiles);

        let id = format!(
            "{}|{}|{}|{}|{}|{}|{}",
            index, raw_name, direction, action, protocol, local_ports, application_name
        );

        FirewallRuleDto {
            id,
            raw_name,
            name,
            description,
            grouping,
            application_name,
            direction,
            action,
            enabled,
            protocol,
            protocol_label,
            local_ports,
            remote_ports,
            profiles,
            profile_labels,
        }
    }

    fn matches_selector(rule: &INetFwRule, sel: &RuleSelector) -> bool {
        let raw_name = bstr_to_string(unsafe { rule.Name() });
        if raw_name != sel.raw_name {
            return false;
        }
        let dir = unsafe { rule.Direction() }
            .map(|d| if d == NET_FW_RULE_DIR_OUT { "out" } else { "in" })
            .unwrap_or("in");
        if dir != sel.direction {
            return false;
        }
        let act = unsafe { rule.Action() }
            .map(|a| if a == NET_FW_ACTION_BLOCK { "block" } else { "allow" })
            .unwrap_or("allow");
        if act != sel.action {
            return false;
        }
        let proto = unsafe { rule.Protocol() }.unwrap_or(256);
        if proto != sel.protocol {
            return false;
        }
        let local_ports = bstr_to_string(unsafe { rule.LocalPorts() });
        if local_ports != sel.local_ports {
            return false;
        }
        let app_name = bstr_to_string(unsafe { rule.ApplicationName() });
        app_name == sel.application_name
    }

    fn enumerate_rules<F>(rules: &INetFwRules, mut visitor: F) -> Result<(), String>
    where
        F: FnMut(INetFwRule) -> bool,
    {
        let unk = unsafe { rules._NewEnum() }
            .map_err(|e| format!("无法枚举防火墙规则: {}", e))?;
        let enum_var: IEnumVARIANT = unk
            .cast()
            .map_err(|e| format!("无法获取规则枚举器: {}", e))?;

        let mut batch: [VARIANT; 64] = std::array::from_fn(|_| VARIANT::default());
        loop {
            let mut fetched: u32 = 0;
            let hr = unsafe { enum_var.Next(&mut batch, &mut fetched) };
            if hr.is_err() || fetched == 0 {
                break;
            }
            for item in &mut batch[..fetched as usize] {
                if let Ok(dispatch) = windows::Win32::System::Com::IDispatch::try_from(&*item) {
                    if let Ok(rule) = dispatch.cast::<INetFwRule>() {
                        if !visitor(rule) {
                            return Ok(());
                        }
                    }
                }
                *item = VARIANT::default();
            }
        }
        Ok(())
    }

    pub fn is_admin() -> bool {
        unsafe { IsUserAnAdmin().as_bool() }
    }

    pub fn list_rules() -> Result<Vec<FirewallRuleDto>, String> {
        let _com = ComGuard::new()?;
        let rules = get_policy_rules()?;
        let mut result = Vec::with_capacity(512);
        let mut idx = 0usize;

        enumerate_rules(&rules, |rule| {
            result.push(rule_to_dto(&rule, idx));
            idx += 1;
            true
        })?;

        Ok(result)
    }

    pub fn set_rule_enabled(selector: RuleSelector, enabled: bool) -> Result<(), String> {
        let _com = ComGuard::new()?;
        let rules = get_policy_rules()?;
        let mut target: Option<INetFwRule> = None;

        enumerate_rules(&rules, |rule| {
            if matches_selector(&rule, &selector) {
                target = Some(rule);
                return false;
            }
            true
        })?;

        let rule = target.ok_or_else(|| "未找到匹配的防火墙规则，请刷新列表后重试".to_string())?;
        let val = if enabled { VARIANT_TRUE } else { VARIANT_FALSE };
        unsafe { rule.SetEnabled(val) }
            .map_err(|e| format!("修改规则状态失败（需要管理员权限）: {}", e))?;
        Ok(())
    }

    pub fn delete_rule(selector: RuleSelector) -> Result<(), String> {
        let _com = ComGuard::new()?;
        let rules = get_policy_rules()?;
        let mut same_name_count = 0usize;
        let mut target: Option<INetFwRule> = None;

        enumerate_rules(&rules, |rule| {
            let raw_name = bstr_to_string(unsafe { rule.Name() });
            if raw_name == selector.raw_name {
                same_name_count += 1;
                if target.is_none() && matches_selector(&rule, &selector) {
                    target = Some(rule);
                }
            }
            true
        })?;

        let rule = target.ok_or_else(|| "未找到匹配的防火墙规则，可能已被删除".to_string())?;

        if same_name_count > 1 {
            // Multiple rules share the exact same Name; rename only the target rule before removing
            // so we never accidentally remove a sibling rule.
            let ts = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let temp_name = format!("__clearwall_del_{}__", ts);
            unsafe { rule.SetName(&BSTR::from(&temp_name)) }
                .map_err(|e| format!("删除规则失败（重命名冲突规则失败）: {}", e))?;
            unsafe { rules.Remove(&BSTR::from(&temp_name)) }
                .map_err(|e| format!("删除规则失败（需要管理员权限）: {}", e))?;
        } else {
            unsafe { rules.Remove(&BSTR::from(&selector.raw_name)) }
                .map_err(|e| format!("删除规则失败（需要管理员权限）: {}", e))?;
        }

        Ok(())
    }

    pub fn add_port_rule(req: AddPortRuleRequest) -> Result<Vec<FirewallRuleDto>, String> {
        let ports = validate_ports(&req.port)?;
        let _com = ComGuard::new()?;
        let rules = get_policy_rules()?;

        let action_str = req.action.as_deref().unwrap_or("allow");
        let dir_str = req.direction.as_deref().unwrap_or("in");

        let action = if action_str == "block" {
            NET_FW_ACTION_BLOCK
        } else {
            NET_FW_ACTION_ALLOW
        };
        let direction = if dir_str == "out" {
            NET_FW_RULE_DIR_OUT
        } else {
            NET_FW_RULE_DIR_IN
        };

        let protocols: Vec<(i32, &str)> = match req.protocol.to_lowercase().as_str() {
            "tcp" => vec![(NET_FW_IP_PROTOCOL_TCP.0, "TCP")],
            "udp" => vec![(NET_FW_IP_PROTOCOL_UDP.0, "UDP")],
            "both" => vec![
                (NET_FW_IP_PROTOCOL_TCP.0, "TCP"),
                (NET_FW_IP_PROTOCOL_UDP.0, "UDP"),
            ],
            other => return Err(format!("不支持的协议类型: {}", other)),
        };

        let base_name = req
            .name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .unwrap_or_else(|| {
                let verb = if action_str == "block" {
                    "阻止端口"
                } else {
                    "开放端口"
                };
                format!("ClearWall - {} {}", verb, ports)
            });

        let mut created = Vec::new();
        for (i, (proto_num, proto_label)) in protocols.iter().enumerate() {
            let rule_name = if protocols.len() > 1 {
                format!("{} ({})", base_name, proto_label)
            } else {
                base_name.clone()
            };

            let rule: INetFwRule = unsafe { CoCreateInstance(&NetFwRule, None, CLSCTX_ALL) }
                .map_err(|e| format!("创建防火墙规则对象失败: {}", e))?;

            unsafe {
                rule.SetName(&BSTR::from(&rule_name))
                    .and_then(|_| rule.SetDescription(&BSTR::from("由 ClearWall 创建的端口规则")))
                    .and_then(|_| rule.SetGrouping(&BSTR::from("ClearWall")))
                    .and_then(|_| rule.SetProtocol(*proto_num))
                    .and_then(|_| rule.SetLocalPorts(&BSTR::from(&ports)))
                    .and_then(|_| rule.SetDirection(direction))
                    .and_then(|_| rule.SetAction(action))
                    .and_then(|_| rule.SetProfiles(NET_FW_PROFILE2_ALL.0))
                    .and_then(|_| rule.SetEnabled(VARIANT_TRUE))
                    .map_err(|e| format!("设置规则属性失败: {}", e))?;

                rules
                    .Add(&rule)
                    .map_err(|e| format!("写入防火墙规则失败（需要管理员权限）: {}", e))?;
            }

            created.push(rule_to_dto(&rule, i));
        }

        Ok(created)
    }

    pub fn add_program_rule(req: AddProgramRuleRequest) -> Result<Vec<FirewallRuleDto>, String> {
        let trimmed_path = req.program_path.trim();
        if trimmed_path.is_empty() {
            return Err("请选择一个 .exe 程序".to_string());
        }
        let path_obj = Path::new(trimmed_path);
        if !path_obj.exists() {
            return Err(format!("文件不存在: {}", trimmed_path));
        }

        let _com = ComGuard::new()?;
        let rules = get_policy_rules()?;

        let is_block = req.action == "block";
        let action = if is_block {
            NET_FW_ACTION_BLOCK
        } else {
            NET_FW_ACTION_ALLOW
        };

        // Smart default: allow -> inbound; block -> both (outbound + inbound)
        let dir_mode = req
            .direction
            .as_deref()
            .unwrap_or(if is_block { "both" } else { "in" });

        let directions = match dir_mode {
            "in" => vec![(NET_FW_RULE_DIR_IN, "入站")],
            "out" => vec![(NET_FW_RULE_DIR_OUT, "出站")],
            "both" => vec![
                (NET_FW_RULE_DIR_OUT, "出站"),
                (NET_FW_RULE_DIR_IN, "入站"),
            ],
            other => return Err(format!("不支持的方向参数: {}", other)),
        };

        let file_name = path_obj
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("程序");

        let base_name = req
            .name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .unwrap_or_else(|| {
                let verb = if is_block { "阻止" } else { "放行" };
                format!("ClearWall - {} {}", verb, file_name)
            });

        let mut created = Vec::new();
        for (i, (dir_val, dir_label)) in directions.iter().enumerate() {
            let rule_name = if directions.len() > 1 {
                format!("{} ({})", base_name, dir_label)
            } else {
                base_name.clone()
            };

            let rule: INetFwRule = unsafe { CoCreateInstance(&NetFwRule, None, CLSCTX_ALL) }
                .map_err(|e| format!("创建防火墙规则对象失败: {}", e))?;

            unsafe {
                rule.SetName(&BSTR::from(&rule_name))
                    .and_then(|_| rule.SetDescription(&BSTR::from("由 ClearWall 创建的程序规则")))
                    .and_then(|_| rule.SetGrouping(&BSTR::from("ClearWall")))
                    .and_then(|_| rule.SetApplicationName(&BSTR::from(trimmed_path)))
                    .and_then(|_| rule.SetProtocol(NET_FW_IP_PROTOCOL_ANY.0))
                    .and_then(|_| rule.SetDirection(*dir_val))
                    .and_then(|_| rule.SetAction(action))
                    .and_then(|_| rule.SetProfiles(NET_FW_PROFILE2_ALL.0))
                    .and_then(|_| rule.SetEnabled(VARIANT_TRUE))
                    .map_err(|e| format!("设置程序规则属性失败: {}", e))?;

                rules
                    .Add(&rule)
                    .map_err(|e| format!("写入防火墙规则失败（需要管理员权限）: {}", e))?;
            }

            created.push(rule_to_dto(&rule, i));
        }

        Ok(created)
    }
}

#[cfg(windows)]
pub use win_impl::{add_port_rule, add_program_rule, delete_rule, is_admin, list_rules, set_rule_enabled};

#[cfg(not(windows))]
pub fn is_admin() -> bool {
    false
}

#[cfg(not(windows))]
pub fn list_rules() -> Result<Vec<FirewallRuleDto>, String> {
    Err("ClearWall 仅支持 Windows 操作系统".to_string())
}

#[cfg(not(windows))]
pub fn set_rule_enabled(_selector: RuleSelector, _enabled: bool) -> Result<(), String> {
    Err("ClearWall 仅支持 Windows 操作系统".to_string())
}

#[cfg(not(windows))]
pub fn delete_rule(_selector: RuleSelector) -> Result<(), String> {
    Err("ClearWall 仅支持 Windows 操作系统".to_string())
}

#[cfg(not(windows))]
pub fn add_port_rule(_req: AddPortRuleRequest) -> Result<Vec<FirewallRuleDto>, String> {
    Err("ClearWall 仅支持 Windows 操作系统".to_string())
}

#[cfg(not(windows))]
pub fn add_program_rule(_req: AddProgramRuleRequest) -> Result<Vec<FirewallRuleDto>, String> {
    Err("ClearWall 仅支持 Windows 操作系统".to_string())
}
