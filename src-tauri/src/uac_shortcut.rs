use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkipUacStatus {
    pub task_exists: bool,
    pub shortcut_exists: bool,
    pub current_exe: String,
    pub shortcut_path: String,
}

#[cfg(windows)]
mod win_impl {
    use super::SkipUacStatus;
    use std::fs;
    use std::os::windows::process::CommandExt;
    use std::path::PathBuf;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const TASK_NAME: &str = "ClearWallSkipUAC";
    const SHORTCUT_FILE: &str = "ClearWall (免UAC).lnk";

    fn xml_escape(input: &str) -> String {
        input
            .replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
            .replace('"', "&quot;")
            .replace('\'', "&apos;")
    }

    fn ps_escape(input: &str) -> String {
        input.replace('\'', "''")
    }

    fn get_desktop_dir() -> Result<PathBuf, String> {
        let output = Command::new("powershell.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; [Environment]::GetFolderPath('Desktop')",
            ])
            .output()
            .map_err(|e| format!("无法获取桌面路径: {}", e))?;

        let path_str = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if path_str.is_empty() {
            return Err("无法解析当前用户桌面目录".to_string());
        }
        Ok(PathBuf::from(path_str))
    }

    fn task_exists() -> bool {
        Command::new("schtasks.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["/Query", "/TN", TASK_NAME])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
    }

    pub fn get_status() -> Result<SkipUacStatus, String> {
        let current_exe = std::env::current_exe()
            .map_err(|e| format!("无法获取当前程序路径: {}", e))?
            .to_string_lossy()
            .to_string();

        let desktop = get_desktop_dir()?;
        let shortcut_path = desktop.join(SHORTCUT_FILE);

        Ok(SkipUacStatus {
            task_exists: task_exists(),
            shortcut_exists: shortcut_path.exists(),
            current_exe,
            shortcut_path: shortcut_path.to_string_lossy().to_string(),
        })
    }

    pub fn install_shortcut() -> Result<SkipUacStatus, String> {
        let exe_path = std::env::current_exe()
            .map_err(|e| format!("无法获取当前程序路径: {}", e))?;
        let exe_str = exe_path.to_string_lossy().to_string();
        let work_dir = exe_path
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        // Build Task Scheduler XML so it works on battery power and never auto-kills.
        let xml = format!(
            r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>Launch ClearWall with administrator privileges without UAC prompt</Description>
  </RegistrationInfo>
  <Triggers />
  <Principals>
    <Principal id="Author">
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>HighestAvailable</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>Parallel</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowHardTerminate>true</AllowHardTerminate>
    <StartWhenAvailable>false</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>
    <IdleSettings>
      <StopOnIdleEnd>false</StopOnIdleEnd>
      <RestartOnIdle>false</RestartOnIdle>
    </IdleSettings>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <Hidden>false</Hidden>
    <RunOnlyIfIdle>false</RunOnlyIfIdle>
    <WakeToRun>false</WakeToRun>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>{}</Command>
      <WorkingDirectory>{}</WorkingDirectory>
    </Exec>
  </Actions>
</Task>"#,
            xml_escape(&exe_str),
            xml_escape(&work_dir)
        );

        let xml_path = std::env::temp_dir().join("clearwall_skip_uac_task.xml");
        // Write UTF-16LE with BOM (standard encoding expected by schtasks /XML)
        let mut utf16_bytes: Vec<u8> = vec![0xFF, 0xFE];
        for unit in xml.encode_utf16() {
            utf16_bytes.extend_from_slice(&unit.to_le_bytes());
        }
        fs::write(&xml_path, utf16_bytes)
            .map_err(|e| format!("写入计划任务临时配置失败: {}", e))?;

        let out = Command::new("schtasks.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args([
                "/Create",
                "/TN",
                TASK_NAME,
                "/XML",
                &xml_path.to_string_lossy(),
                "/F",
            ])
            .output()
            .map_err(|e| format!("执行 schtasks 失败: {}", e))?;

        let _ = fs::remove_file(&xml_path);

        if !out.status.success() {
            let stderr = String::from_utf8_lossy(&out.stderr);
            let stdout = String::from_utf8_lossy(&out.stdout);
            return Err(format!(
                "注册计划任务失败（需要管理员权限）: {} {}",
                stdout.trim(),
                stderr.trim()
            ));
        }

        // Create Desktop shortcut pointing to schtasks /run /tn "ClearWallSkipUAC" with minimized window & ClearWall icon
        let desktop = get_desktop_dir()?;
        let shortcut_path = desktop.join(SHORTCUT_FILE);
        let shortcut_str = shortcut_path.to_string_lossy().to_string();

        let ps_script = format!(
            "$ws = New-Object -ComObject WScript.Shell; \
             $sc = $ws.CreateShortcut('{}'); \
             $sc.TargetPath = \"$env:SystemRoot\\System32\\schtasks.exe\"; \
             $sc.Arguments = '/run /tn \"{}\"'; \
             $sc.IconLocation = '{},0'; \
             $sc.WindowStyle = 7; \
             $sc.Description = 'ClearWall (免 UAC 管理员启动)'; \
             $sc.Save()",
            ps_escape(&shortcut_str),
            TASK_NAME,
            ps_escape(&exe_str)
        );

        let ps_out = Command::new("powershell.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
            .output()
            .map_err(|e| format!("创建桌面快捷方式失败: {}", e))?;

        if !ps_out.status.success() {
            let stderr = String::from_utf8_lossy(&ps_out.stderr);
            return Err(format!("创建桌面快捷方式失败: {}", stderr.trim()));
        }

        get_status()
    }

    pub fn remove_shortcut() -> Result<SkipUacStatus, String> {
        if task_exists() {
            let out = Command::new("schtasks.exe")
                .creation_flags(CREATE_NO_WINDOW)
                .args(["/Delete", "/TN", TASK_NAME, "/F"])
                .output()
                .map_err(|e| format!("删除计划任务失败: {}", e))?;
            if !out.status.success() {
                let stderr = String::from_utf8_lossy(&out.stderr);
                return Err(format!("删除计划任务失败: {}", stderr.trim()));
            }
        }

        let desktop = get_desktop_dir()?;
        let shortcut_path = desktop.join(SHORTCUT_FILE);
        if shortcut_path.exists() {
            fs::remove_file(&shortcut_path)
                .map_err(|e| format!("删除桌面快捷方式失败: {}", e))?;
        }

        get_status()
    }
}

#[cfg(windows)]
pub use win_impl::{get_status, install_shortcut, remove_shortcut};

#[cfg(not(windows))]
pub fn get_status() -> Result<SkipUacStatus, String> {
    Err("仅支持 Windows".to_string())
}

#[cfg(not(windows))]
pub fn install_shortcut() -> Result<SkipUacStatus, String> {
    Err("仅支持 Windows".to_string())
}

#[cfg(not(windows))]
pub fn remove_shortcut() -> Result<SkipUacStatus, String> {
    Err("仅支持 Windows".to_string())
}
