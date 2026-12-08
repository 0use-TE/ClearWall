export type RuleDirection = "in" | "out";
export type RuleAction = "allow" | "block";

export interface FirewallRule {
  id: string;
  rawName: string;
  name: string;
  description: string;
  grouping: string;
  applicationName: string;
  direction: RuleDirection;
  action: RuleAction;
  enabled: boolean;
  protocol: number;
  protocolLabel: string;
  localPorts: string;
  remotePorts: string;
  profiles: number;
  profileLabels: string[];
}

export interface RuleSelector {
  rawName: string;
  direction: RuleDirection;
  action: RuleAction;
  protocol: number;
  localPorts: string;
  applicationName: string;
}

export interface AddPortRuleRequest {
  port: string;
  protocol: "tcp" | "udp" | "both";
  name?: string;
  action?: RuleAction;
  direction?: RuleDirection;
}

export interface AddProgramRuleRequest {
  programPath: string;
  action: RuleAction;
  direction?: "in" | "out" | "both";
  name?: string;
}

export interface SkipUacStatus {
  taskExists: boolean;
  shortcutExists: boolean;
  currentExe: string;
  shortcutPath: string;
}
