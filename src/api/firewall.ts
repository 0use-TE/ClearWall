import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AddPortRuleRequest,
  AddProgramRuleRequest,
  FirewallRule,
  RuleSelector,
  SkipUacStatus,
} from "../types/firewall";

export function toSelector(rule: FirewallRule): RuleSelector {
  return {
    rawName: rule.rawName,
    direction: rule.direction,
    action: rule.action,
    protocol: rule.protocol,
    localPorts: rule.localPorts,
    applicationName: rule.applicationName,
  };
}

export async function checkIsAdmin(): Promise<boolean> {
  return invoke<boolean>("check_is_admin");
}

export async function listFirewallRules(): Promise<FirewallRule[]> {
  return invoke<FirewallRule[]>("list_firewall_rules");
}

export async function setFirewallRuleEnabled(
  rule: FirewallRule,
  enabled: boolean
): Promise<void> {
  return invoke<void>("set_firewall_rule_enabled", {
    selector: toSelector(rule),
    enabled,
  });
}

export async function deleteFirewallRule(rule: FirewallRule): Promise<void> {
  return invoke<void>("delete_firewall_rule", {
    selector: toSelector(rule),
  });
}

export async function addPortFirewallRule(
  req: AddPortRuleRequest
): Promise<FirewallRule[]> {
  return invoke<FirewallRule[]>("add_port_firewall_rule", { req });
}

export async function addProgramFirewallRule(
  req: AddProgramRuleRequest
): Promise<FirewallRule[]> {
  return invoke<FirewallRule[]>("add_program_firewall_rule", { req });
}

export async function pickExecutableFile(): Promise<string | null> {
  const selected = await open({
    title: "选择应用程序 (.exe)",
    multiple: false,
    directory: false,
    filters: [
      {
        name: "可执行程序",
        extensions: ["exe"],
      },
      {
        name: "所有文件",
        extensions: ["*"],
      },
    ],
  });
  if (typeof selected === "string") {
    return selected;
  }
  return null;
}

export async function getSkipUacStatus(): Promise<SkipUacStatus> {
  return invoke<SkipUacStatus>("get_skip_uac_status");
}

export async function installSkipUacShortcut(): Promise<SkipUacStatus> {
  return invoke<SkipUacStatus>("install_skip_uac_shortcut");
}

export async function removeSkipUacShortcut(): Promise<SkipUacStatus> {
  return invoke<SkipUacStatus>("remove_skip_uac_shortcut");
}
