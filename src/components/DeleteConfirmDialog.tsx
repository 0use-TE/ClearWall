import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Text,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import type { FirewallRule } from "../types/firewall";

const useStyles = makeStyles({
  meta: {
    marginTop: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: tokens.borderRadiusMedium,
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
    fontSize: tokens.fontSizeBase200,
    wordBreak: "break-all",
  },
});

interface DeleteConfirmDialogProps {
  rule: FirewallRule | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: (rule: FirewallRule) => Promise<void>;
}

export function DeleteConfirmDialog({
  rule,
  deleting,
  onCancel,
  onConfirm,
}: DeleteConfirmDialogProps) {
  const styles = useStyles();

  return (
    <Dialog
      open={Boolean(rule)}
      onOpenChange={(_, data) => {
        if (!data.open && !deleting) onCancel();
      }}
    >
      <DialogSurface>
        <DialogBody>
          <DialogTitle>确认删除防火墙规则？</DialogTitle>
          <DialogContent>
            {rule && (
              <>
                <Text>
                  此操作会直接从 Windows 防火墙中移除该规则且无法撤销。
                </Text>
                <div className={styles.meta}>
                  <Text weight="semibold">{rule.name}</Text>
                  <Text>
                    方向：{rule.direction === "in" ? "入站" : "出站"} · 动作：
                    {rule.action === "allow" ? "允许" : "阻止"} · 协议：
                    {rule.protocolLabel}
                    {rule.localPorts && rule.localPorts !== "*"
                      ? ` · 端口：${rule.localPorts}`
                      : ""}
                  </Text>
                  {rule.applicationName && (
                    <Text>程序：{rule.applicationName}</Text>
                  )}
                </div>
              </>
            )}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onCancel} disabled={deleting}>
              取消
            </Button>
            <Button
              appearance="primary"
              onClick={() => rule && void onConfirm(rule)}
              disabled={deleting}
            >
              {deleting ? "正在删除..." : "确认删除"}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
